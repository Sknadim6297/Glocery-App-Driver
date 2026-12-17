import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  filterResolvedLiveAssignments,
  getTargetAssignmentDiagnostics,
  mapDriverAssignmentsToOffers,
  retainPresentUnidentifiedResolutions,
  shouldApplyAssignmentFeedResponse,
} from '../auth/mapDriverAssignments';

describe('mapDriverAssignmentsToOffers', () => {
  it('maps PascalCase list without inventing phones or amounts', () => {
    const offers = mapDriverAssignmentsToOffers({
      Status: 'Success',
      Orders: [
        {
          OrderId: 'ORD-1001',
          AssignmentId: 'assignment-1001',
          DeliveryAddress: 'House 12, Mayapur',
          PaymentMode: 'COD',
          TotalAmount: 420,
          ItemCount: 2,
          CustomerName: 'Rahul',
        },
      ],
    });
    assert.equal(offers.length, 1);
    assert.equal(offers[0]?.id, 'ORD-1001');
    assert.equal(offers[0]?.dropoff, 'House 12, Mayapur');
    assert.equal(offers[0]?.payment, 'COD');
    assert.equal(offers[0]?.customerName, 'Rahul');
    assert.equal(offers[0]?.customerPhone, undefined);
    assert.match(offers[0]?.collectAmount ?? '', /420/);
  });

  it('returns empty when payload has no order ids', () => {
    assert.deepEqual(mapDriverAssignmentsToOffers({ Status: 'Success', Orders: [{}] }), []);
  });

  it('prefers OrderId over AssignmentId for accept path identity', () => {
    const offers = mapDriverAssignmentsToOffers({
      Status: 'Success',
      Orders: [
        {
          AssignmentId: 'asn-999',
          OrderId: 'A7743AC46EE5B4A719A',
          TotalAmount: 210,
          PaymentMode: 'Prepaid',
          OrderStatus: 'CONFIRMED',
        },
      ],
    });
    assert.equal(offers.length, 1);
    assert.equal(offers[0]?.id, 'A7743AC46EE5B4A719A');
    assert.equal(offers[0]?.assignmentId, 'asn-999');
  });

  it('accepts offered assignments and preserves their API identity and raw status', () => {
    const offers = mapDriverAssignmentsToOffers({
      Orders: [
        {
          OrderId: 'A201B92CD5D9E467285',
          AssignmentId: 'assignment-17',
          AssignmentStatus: 'offered',
        },
      ],
    });

    assert.equal(offers.length, 1);
    assert.equal(offers[0]?.id, 'A201B92CD5D9E467285');
    assert.equal(offers[0]?.assignmentId, 'assignment-17');
    assert.equal(offers[0]?.assignmentStatus, 'offered');
    assert.equal(offers[0]?.status, 'Offered');
  });

  it('reports target assignment status while masking assignment identifiers', () => {
    assert.deepEqual(
      getTargetAssignmentDiagnostics(
        {
          Orders: [
            {
              OrderId: 'A201B92CD5D9E467285',
              AssignmentId: 'assignment-9081726',
              AssignmentStatus: 'offered',
              CustomerName: 'not logged',
            },
          ],
        },
        'A201B92CD5D9E467285',
      ),
      [{
        assignmentIdSuffix: '…1726',
        statusField: 'AssignmentStatus',
        rawStatus: 'offered',
      }],
    );
  });

  it('keeps same OrderId rows when backend assignment identities differ', () => {
    const offers = mapDriverAssignmentsToOffers({
      Orders: [
        { OrderId: 'ORD-1', AssignmentId: 'asn-old', AssignmentStatus: 'Rejected' },
        { OrderId: 'ORD-1', AssignmentId: 'asn-new', AssignmentStatus: 'Assigned' },
      ],
    });
    assert.equal(offers.length, 1);
    assert.equal(offers[0]?.id, 'ORD-1');
    assert.equal(offers[0]?.assignmentId, 'asn-new');
    assert.equal(offers[0]?.assignmentStatus, 'Assigned');
  });

  it('excludes explicit non-offerable backend statuses', () => {
    const offers = mapDriverAssignmentsToOffers({
      Orders: [
        { OrderId: 'accepted', AssignmentId: 'a1', AssignmentStatus: 'Accepted' },
        { OrderId: 'rejected', AssignmentId: 'a2', AssignmentStatus: 'Rejected' },
        { OrderId: 'available', AssignmentId: 'a3', AssignmentStatus: 'Available' },
      ],
    });
    assert.deepEqual(offers.map((offer) => offer.id), ['available']);
  });

  it('does not invent an order id from AssignmentId alone', () => {
    assert.deepEqual(
      mapDriverAssignmentsToOffers({ Orders: [{ AssignmentId: 'asn-1' }] }),
      [],
    );
  });

  it('does not assume prepaid when payment type is absent or unrecognized', () => {
    const offers = mapDriverAssignmentsToOffers({
      Orders: [
        { OrderId: 'ORD-NO-PAYMENT', AssignmentId: 'assignment-no-payment' },
        {
          OrderId: 'ORD-UNKNOWN-PAYMENT',
          AssignmentId: 'assignment-unknown-payment',
          PaymentMode: 'Unpaid',
        },
      ],
    });

    assert.equal(offers[0]?.payment, undefined);
    assert.equal(offers[1]?.payment, undefined);
  });

  it('suppresses only the resolved assignment, not a new assignment for the same order', () => {
    const offers = mapDriverAssignmentsToOffers({
      Orders: [
        { OrderId: 'ORD-1', AssignmentId: 'asn-old', AssignmentStatus: 'Assigned' },
        { OrderId: 'ORD-1', AssignmentId: 'asn-new', AssignmentStatus: 'Assigned' },
      ],
    });
    const visible = filterResolvedLiveAssignments(
      offers,
      new Set(['assignment:asn-old']),
      new Set(),
    );
    assert.deepEqual(visible.map((offer) => offer.assignmentId), ['asn-new']);
  });

  it('releases OrderId suppression only after a successful absent feed', () => {
    const offer = mapDriverAssignmentsToOffers({
      Orders: [{ OrderId: 'ORD-1', AssignmentId: 'assignment-1' }],
    });
    const resolution = new Set(['ORD-1']);
    assert.equal(retainPresentUnidentifiedResolutions(resolution, offer).has('ORD-1'), true);
    const afterAbsentFeed = retainPresentUnidentifiedResolutions(resolution, []);
    assert.equal(afterAbsentFeed.has('ORD-1'), false);
    assert.equal(filterResolvedLiveAssignments(offer, new Set(), afterAbsentFeed).length, 1);
  });

  it('rejects older assignment responses and responses predating a mutation', () => {
    assert.equal(shouldApplyAssignmentFeedResponse({
      requestSequence: 1,
      latestRequestSequence: 2,
      mutationVersionAtRequest: 3,
      currentMutationVersion: 3,
    }), false);
    assert.equal(shouldApplyAssignmentFeedResponse({
      requestSequence: 2,
      latestRequestSequence: 2,
      mutationVersionAtRequest: 3,
      currentMutationVersion: 4,
    }), false);
    assert.equal(shouldApplyAssignmentFeedResponse({
      requestSequence: 2,
      latestRequestSequence: 2,
      mutationVersionAtRequest: 4,
      currentMutationVersion: 4,
    }), true);
  });
});
