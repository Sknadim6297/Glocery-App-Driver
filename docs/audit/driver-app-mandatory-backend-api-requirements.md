# Mayapur Bazaar Driver App — Mandatory Backend API Requirements

**Audience:** Backend developer (self-contained handover)  
**Repository evidence:** `Glocery-App-Driver` (Expo Driver App)  
**Audit date:** 2026-11-27  
**Live verification:** **UNVERIFIED** — Driver App has **zero** app-owned HTTP clients, base URL, or tokens.  
**Companion docs:**
- [`driver-app-full-api-audit.md`](./driver-app-full-api-audit.md)
- [`driver-app-api-contract.openapi.yaml`](./driver-app-api-contract.openapi.yaml)
- [`driver-app-api.postman_collection.json`](./driver-app-api.postman_collection.json)

---

## 0. Conventions (PROPOSED vs existing)

| Item | Value | Status |
|------|--------|--------|
| Proposed base URL | `https://api.supertrading.online` | Same host as customer app (`EXPO_PUBLIC_API_BASE_URL` in sibling `groceryapp-mobile`) |
| Proposed path prefix | `/api/driver/v1` | **PROPOSED** — no driver routes exist in Driver App or customer `api.ts` |
| Customer path convention (existing) | `/api/values/...` | Existing customer ASP.NET Help surface — **do not treat as driver APIs** |
| Response envelope (align) | `{ "Status": "Success" \| "Failed", "Message": string, ... }` | Inferred from customer `interpretCustomerResponse` (`Status` / `status` = `"Success"`) |
| Auth (PROPOSED) | `Authorization: Bearer <accessToken>` | **PROPOSED** — required for driver ownership; customer app today often lacks Bearer |
| Content-Type | `application/json` (multipart for uploads) | Align with customer axios client |
| Money | Integer **paise** (`amountPaise`) | Matches Driver App domain (`unitPricePaise`, `originalBillPaise`, COD ledger) |
| Stages | See §2 | From `DeliveryStage` in `src/constants/dashboardDemo.ts` |

**Labeling rule:** Every endpoint below is **PROPOSED** unless explicitly marked existing. None are implemented or verified live for drivers.

**Class C (modify existing):** **0** — no driver endpoints exist to patch.  
**Class D (mandatory new):** **24** APIs below (P0: 20, P1: 4).

---

## 1. Consolidated mandatory endpoint summary

| ID | Priority | Method | PROPOSED path | Feature | Primary screens |
|----|----------|--------|---------------|---------|-----------------|
| DRV-API-001 | P0 | POST | `/api/driver/v1/auth/send-otp` | Send login OTP | `/login`, `/otp` |
| DRV-API-002 | P0 | POST | `/api/driver/v1/auth/verify-otp` | Verify OTP + session | `/otp` |
| DRV-API-003 | P0 | POST | `/api/driver/v1/auth/logout` | Revoke session | Profile / sidebar |
| DRV-API-004 | P0 | GET | `/api/driver/v1/me` | Driver profile + approval + duty | `/`, `/profile`, gates |
| DRV-API-005 | P0 | POST | `/api/driver/v1/registration` | Submit / update registration | onboarding screens |
| DRV-API-006 | P0 | POST | `/api/driver/v1/registration/documents` | Upload KYC / vehicle docs | `/onboarding/documents`, `/profile-upload` |
| DRV-API-007 | P0 | GET | `/api/driver/v1/approval/status` | Approval status | `/approval/status` |
| DRV-API-008 | P0 | POST | `/api/driver/v1/duty/check-in` | Start shift | `/duty/check-in` |
| DRV-API-009 | P0 | POST | `/api/driver/v1/duty/check-out` | End shift | Dashboard / duty |
| DRV-API-010 | P0 | GET | `/api/driver/v1/orders/assignments` | Offer / assigned feed | `/orders/new`, `/dashboard` |
| DRV-API-011 | P0 | GET | `/api/driver/v1/orders/{orderId}` | Order details | request / active / piece-review |
| DRV-API-012 | P0 | POST | `/api/driver/v1/orders/{orderId}/accept` | Accept offer | `/orders/request` |
| DRV-API-013 | P0 | POST | `/api/driver/v1/orders/{orderId}/reject` | Reject offer | `/orders/request` |
| DRV-API-014 | P0 | POST | `/api/driver/v1/orders/{orderId}/stage` | Advance delivery stage | `/delivery/active` |
| DRV-API-015 | P0 | POST | `/api/driver/v1/orders/{orderId}/pickup/verify` | Server pickup QR/box verify | `/delivery/pickup-scan` |
| DRV-API-016 | P0 | POST | `/api/driver/v1/orders/{orderId}/piece-review` | Item consent + server bill | `/delivery/piece-review` |
| DRV-API-017 | P0 | POST | `/api/driver/v1/orders/{orderId}/payment/confirm` | Confirm cash/prepaid settlement | `/delivery/payment` |
| DRV-API-018 | P0 | POST | `/api/driver/v1/orders/{orderId}/proof` | Upload proof photos | `/delivery/proof-of-delivery` |
| DRV-API-019 | P0 | POST | `/api/driver/v1/orders/{orderId}/complete` | Complete delivery | `/delivery/final-review` |
| DRV-API-020 | P0 | POST | `/api/driver/v1/orders/{orderId}/issues` | Report failed delivery | `/delivery/active` |
| DRV-API-021 | P0 | POST | `/api/driver/v1/orders/{orderId}/return` | Return-to-store flow | `/delivery/active`, back-to-store |
| DRV-API-022 | P0 | GET | `/api/driver/v1/orders/history` | Delivery history | `/orders/history` |
| DRV-API-023 | P0 | GET | `/api/driver/v1/earnings/summary` | Earnings summary | `/earnings`, dashboard |
| DRV-API-024 | P0 | POST | `/api/driver/v1/cod/settlements` | COD handover batch | `/partner/cod-settlement` |
| DRV-API-025 | P0 | GET | `/api/driver/v1/cod/ledger` | COD ledger snapshot | `/earnings`, COD screens |
| DRV-API-026 | P0 | POST | `/api/driver/v1/location/heartbeat` | Driver location ping | Background / active delivery |
| DRV-API-027 | P0 | POST | `/api/driver/v1/devices/push-token` | Register push token | App boot / settings |
| DRV-API-028 | P1 | GET | `/api/driver/v1/duty/attendance` | Shift calendar | `/attendance` |
| DRV-API-029 | P1 | GET | `/api/driver/v1/cod/settlements` | List COD settlements | COD settlement |
| DRV-API-030 | P1 | POST | `/api/driver/v1/orders/{orderId}/return/complete` | Confirm store handover | Return flow |
| DRV-API-031 | P1 | GET | `/api/driver/v1/finance/transactions` | Transaction list | `/partner/transactions` |

> Count used in audit summary: **24 P0** endpoints (001–027 excluding optional split of 025 as companion to 024; treat **001–027 as P0 set = 27** if 025/026/027 counted separately). Final P0 mandatory set for GO: **DRV-API-001 … 027**. P1: **028–031**.

**Excluded from mandatory (Class E):** Scan & Pay / UPI PG, referral, joining bonus, asset wallet, training, performance, invoice PDF, support tickets, payouts product, admin simulate approval, FAQ CMS.

---

## 2. Shared domain model (from frontend evidence)

### 2.1 Delivery stages (forward-only)

Source: `src/constants/dashboardDemo.ts` L29–54; transitions `src/orders/demoOrderState.ts` ~L942–1004.

| Stage | Label | Notes |
|-------|-------|-------|
| `accepted` | Assigned | Legacy id; accept may seed `arrived_pickup` in demo |
| `arrived_pickup` | Arrived at Pickup | |
| `picked_up` | Picked Up | Requires pickup verified |
| `en_route` | En Route | |
| `arrived_customer` | Reached Customer | Required before complete |
| `delivered` | Delivered | **Only** via complete API — not via stage advance |

**Allowed transitions (PROPOSED server machine):**

```
accepted → arrived_pickup → picked_up → en_route → arrived_customer → delivered
```

- Reject backward jumps and skips that violate pickup verification.
- Demo skip: if pickup already verified from `accepted`, jump to `picked_up` is allowed locally — server may optionally allow the same **only** after successful DRV-API-015.

### 2.2 Completion blockers (server must re-validate)

Source: `src/orders/deliveryCompletion.ts` L17–164.

| Code | Meaning |
|------|---------|
| `missing_order` | Order not found / not assigned to driver |
| `wrong_stage` | Not `arrived_customer` |
| `pickup_unverified` | Pickup not verified |
| `piece_review_required` | Piece review not confirmed |
| `payment_required` | Customer payment not confirmed |
| `proof_required` | < 1 proof photo |
| `no_accepted_items` | All items rejected |
| `pricing_unresolved` | COD bill unresolved after rejections |
| `return_pending` / `return_required` | Return workflow active / required |
| `busy` | Concurrent conflicting action |
| `already_completed` | Idempotent duplicate |

### 2.3 Delivery OTP — unresolved product decision

Frontend **intentionally excludes** delivery OTP (`deliveryCompletion.ts` L4–5, L62).  
**Assumption requiring confirmation:** If ops policy requires customer handoff OTP for COD/integrity, add a **new** verify-otp-at-delivery endpoint and UI. Until confirmed, it is **not** listed as a decided mandatory product feature — but security § in full audit flags the risk.

---

## 3. End-to-end driver workflow — API call sequence

```text
[Unauthenticated]
001 send-otp → 002 verify-otp → store accessToken
004 GET /me  (approvalStatus, dutyStatus)

[If unregistered / incomplete]
005 registration → 006 documents → 007 approval/status (poll)

[Approved]
008 duty/check-in (storeId + optional lat/lng)
027 devices/push-token
026 location/heartbeat (periodic while checked_in)

[Dispatch loop]
010 GET assignments (poll / push-driven refresh)
011 GET order/{id} (before accept for store-assigned; after accept for full PII)
012 accept  OR  013 reject

[Active delivery]
014 stage → arrived_pickup
015 pickup/verify (qr | box_code)
014 stage → picked_up → en_route → arrived_customer
016 piece-review (server returns billSnapshot)
017 payment/confirm (cash | prepaid)  // COD amount server-authoritative
018 proof (multipart 1–3 photos)
019 complete  // idempotent

[Failure path]
020 issues → (retry: 014 en_route) OR 021 return → 030 return/complete

[After deliveries]
022 history | 023 earnings | 025 cod/ledger | 024 cod/settlements
009 duty/check-out (blocked if active order or unsettled COD if policy on)

003 logout
```

---

## 4. Implementation-ready API contracts

Common error envelope (all APIs):

```json
{
  "Status": "Failed",
  "Message": "Human-readable error",
  "ErrorCode": "ORDER_NOT_ASSIGNED"
}
```

Common HTTP statuses: `200` success, `400` validation, `401` unauthorized, `403` forbidden (wrong driver / wrong stage), `404` not found, `409` conflict (accept race / duplicate complete), `422` business rule, `429` rate limit (OTP), `500` server.

Common headers (authenticated):

| Header | Required | Example |
|--------|----------|---------|
| `Authorization` | Yes (except 001–002) | `Bearer eyJ...` |
| `Accept` | Yes | `application/json` |
| `Content-Type` | Yes (JSON bodies) | `application/json` |
| `Idempotency-Key` | Where noted | UUID v4 |

---

### DRV-API-001 — Send login OTP (P0)

| Field | Value |
|-------|--------|
| Purpose | Start driver authentication with India mobile |
| Why backend | OTP generation/delivery must be server-side; frontend only validates 10-digit format (`phoneValidation.ts`, `/login`) |
| Method / path | `POST /api/driver/v1/auth/send-otp` **PROPOSED** |
| Auth | None |
| Screen | `src/app/login.tsx` |

**Request**

```json
{
  "mobile": "9830112201",
  "countryCode": "+91"
}
```

| Field | Type | Required | Validation |
|-------|------|----------|------------|
| `mobile` | string | Yes | 10-digit Indian mobile |
| `countryCode` | string | No | Default `+91` |

**Success `200`**

```json
{
  "Status": "Success",
  "Message": "OTP sent",
  "otpExpiresInSeconds": 300,
  "resendAvailableInSeconds": 30
}
```

**Errors:** `400` invalid mobile; `429` too many sends; `404` unknown driver (or `200` with generic message to avoid enumeration — **backend policy**).

**Acceptance:** OTP SMS/WhatsApp delivered; resend cooldown enforced; no OTP returned in response body.

---

### DRV-API-002 — Verify OTP (P0)

| Field | Value |
|-------|--------|
| Purpose | Exchange OTP for session tokens |
| Why backend | Replace demo OTP `12345` / any 5-digit (`DemoSessionContext.tsx` L49–59, `preview.ts` L15) |
| Method / path | `POST /api/driver/v1/auth/verify-otp` **PROPOSED** |
| Auth | None |
| Screen | `src/app/otp.tsx` |

**Request**

```json
{
  "mobile": "9830112201",
  "otp": "482913"
}
```

**Success `200`**

```json
{
  "Status": "Success",
  "Message": "Verified",
  "accessToken": "<jwt>",
  "refreshToken": "<opaque>",
  "expiresInSeconds": 86400,
  "driver": {
    "driverId": "drv_1001",
    "mobile": "9830112201",
    "displayName": "Rahul Sen",
    "approvalStatus": "approved",
    "dutyStatus": "checked_out"
  }
}
```

| Field | Type | Required | Notes |
|-------|------|----------|-------|
| `accessToken` | string | Yes | Never log |
| `driver.approvalStatus` | enum | Yes | `unregistered` \| `pending_approval` \| `approved` \| `rejected` \| `suspended` (`dutyDemo.ts`) |
| `driver.dutyStatus` | enum | Yes | `checked_in` \| `checked_out` |

**Errors:** `400` invalid OTP; `401` expired OTP; `403` suspended.

**Idempotency:** Re-verify with same OTP within TTL may return same session or new tokens — document choice.

---

### DRV-API-003 — Logout (P0)

`POST /api/driver/v1/auth/logout` **PROPOSED**  
Auth: Bearer. Body optional `{ "refreshToken": "..." }`.  
Success: `{ "Status": "Success", "Message": "Logged out" }`.  
Must revoke access + refresh. Screen: profile / sidebar sign-out.

---

### DRV-API-004 — Get current driver (P0)

`GET /api/driver/v1/me` **PROPOSED**  
Auth: Bearer.  
Powers `/` redirect + `accessGuard.ts` operational gates.

**Success**

```json
{
  "Status": "Success",
  "Message": "OK",
  "driver": {
    "driverId": "drv_1001",
    "mobile": "9830112201",
    "displayName": "Rahul Sen",
    "approvalStatus": "approved",
    "dutyStatus": "checked_in",
    "assignedStore": {
      "storeId": "store-mayapur-hub-01",
      "name": "Mayapur Bazaar Hub",
      "address": "Mayapur, Nadia, WB"
    },
    "vehicle": {
      "type": "bike",
      "registrationNumber": "WB52AB1234"
    }
  }
}
```

---

### DRV-API-005 — Registration submit (P0)

`POST /api/driver/v1/registration` **PROPOSED**  
Screens: `basic-details`, `address-details`.  
Persists partner KYC data currently held only in `RegistrationDocumentsContext` / local forms.

**Request (example)**

```json
{
  "fullName": "Rahul Sen",
  "dateOfBirth": "1995-04-12",
  "gender": "male",
  "address": {
    "line1": "House 12, Gouranga Road",
    "line2": "",
    "city": "Mayapur",
    "state": "West Bengal",
    "pincode": "741313"
  },
  "vehicleType": "bike",
  "vehicleRegistrationNumber": "WB52AB1234"
}
```

**Success:** `{ "Status": "Success", "Message": "Registration saved", "approvalStatus": "pending_approval" }`  
**Validation:** Required identity + address + vehicle fields; reject incomplete payloads with field errors.

---

### DRV-API-006 — Document upload (P0)

`POST /api/driver/v1/registration/documents` **PROPOSED** (multipart)  
Screens: `onboarding/documents`, `profile-upload`.  
Replaces `pickDocumentFile` local `local://` stubs.

**multipart fields:** `documentType` (`aadhaar`|`pan`|`dl`|`rc`|`profile_photo`|… per `vehicleDocuments.ts`), `file` (jpeg/png/pdf), optional `vehicleType`.

**Success**

```json
{
  "Status": "Success",
  "Message": "Uploaded",
  "document": {
    "documentType": "dl",
    "documentId": "doc_7781",
    "status": "uploaded"
  }
}
```

**Security:** Private storage; signed URLs only; virus scan recommended.

---

### DRV-API-007 — Approval status (P0)

`GET /api/driver/v1/approval/status` **PROPOSED**  
Screen: `approval/status.tsx`. **Admin simulate buttons are frontend-only / E — do not expose in driver API.**

```json
{
  "Status": "Success",
  "Message": "OK",
  "approvalStatus": "pending_approval",
  "reason": null,
  "updatedAt": "2026-11-27T08:00:00Z"
}
```

---

### DRV-API-008 — Duty check-in (P0)

| Field | Value |
|-------|--------|
| Why backend | Demo is slide-only with no store presence (`duty/check-in.tsx`, `demoDutyState.ts`) |
| Method / path | `POST /api/driver/v1/duty/check-in` **PROPOSED** |

**Request**

```json
{
  "storeId": "store-mayapur-hub-01",
  "lat": 23.4241,
  "lng": 88.3880,
  "accuracyMeters": 12.5,
  "clientCheckedInAt": "2026-11-27T09:00:00Z"
}
```

| Field | Type | Required | Rules |
|-------|------|----------|-------|
| `storeId` | string | Yes | Must match assigned store |
| `lat`,`lng` | number | Recommended | Server may enforce geofence (product) |
| `accuracyMeters` | number | No | |

**Success**

```json
{
  "Status": "Success",
  "Message": "Checked in",
  "dutyStatus": "checked_in",
  "shiftId": "shift_9001",
  "checkedInAt": "2026-11-27T09:00:02Z"
}
```

**Errors:** `403` not approved; `422` already checked in; `422` outside geofence (if enabled).

---

### DRV-API-009 — Duty check-out (P0)

`POST /api/driver/v1/duty/check-out` **PROPOSED**

```json
{
  "shiftId": "shift_9001",
  "lat": 23.4241,
  "lng": 88.3880
}
```

**Business rules (from `demoDutyState.ts` check-out guards):** Reject if active deliveries exist; optionally reject if unsettled COD when `REQUIRE_SETTLED_COD_BEFORE_CHECKOUT` policy is enabled server-side (frontend flag currently `false` in `financePolicy.ts`).

---

### DRV-API-010 — Assignments feed (P0)

`GET /api/driver/v1/orders/assignments` **PROPOSED**  
Query: `status=available,assigned` optional.  
Screens: `/orders/new`, dashboard alerts. Replaces `DEMO_ASSIGNMENT_DELAY_MS` fake timer.

**Success**

```json
{
  "Status": "Success",
  "Message": "OK",
  "orders": [
    {
      "orderId": "ACR148902",
      "pickup": "Mayapur Bazaar Hub",
      "pickupAddress": "Hub Gate 2",
      "dropoff": "Gouranga Road",
      "distanceKm": 2.4,
      "etaMinutes": 18,
      "payment": "COD",
      "itemCount": 6,
      "itemsSummary": "Oil, Atta, …",
      "collectAmountPaise": 42000,
      "driverPayoutPaise": 4500,
      "status": "Assigned",
      "storeAssigned": true,
      "assignedAt": "2026-11-27T09:05:00Z",
      "offerDeadlineAt": null
    }
  ]
}
```

**Authorization:** Only orders assigned to authenticated driver.  
**Privacy:** Omit customer phone/name until accept unless store-assigned policy says otherwise (`newOrderRequest.ts` forbidden fields include OTP).

---

### DRV-API-011 — Order details (P0)

`GET /api/driver/v1/orders/{orderId}` **PROPOSED**  
Shape mirrors `DemoAssignedOrderDetails` + active delivery flags (`assignedOrderDemo.ts` L39–66).

**Success (excerpt)**

```json
{
  "Status": "Success",
  "Message": "OK",
  "order": {
    "orderId": "ACR148902",
    "stage": "arrived_pickup",
    "payment": "COD",
    "customerName": "Ananya Das",
    "customerPhone": "+919830112201",
    "storePhone": "+913473245100",
    "hubName": "Mayapur Bazaar Hub",
    "pickupBoxNumber": "4826",
    "pickupTableLabel": "Pickup Table A",
    "pickupQrHint": "Scan bag QR at table",
    "notes": null,
    "pricingExtras": {
      "deliveryFeePaise": 4000,
      "packagingFeePaise": 2000,
      "taxPaise": 2500,
      "discountPaise": 1000
    },
    "originalBillPaise": 42000,
    "items": [
      {
        "id": "i902-1",
        "name": "Aashirvaad Atta 5kg",
        "qty": 2,
        "consentedQty": 2,
        "unit": "pack",
        "unitPricePaise": 4000,
        "category": "Staples",
        "imageUrl": "https://cdn.example.com/p1.jpg"
      }
    ],
    "pickupVerified": false,
    "pieceReviewConfirmed": false,
    "customerPaymentConfirmed": false
  }
}
```

**Note:** Do **not** return raw reusable pickup secret beyond what verify endpoint needs; QR payload validation is server-side on DRV-API-015.

---

### DRV-API-012 — Accept order (P0)

`POST /api/driver/v1/orders/{orderId}/accept` **PROPOSED**  
Screen: `orders/request.tsx` → `acceptDemoOrder` rules.

**Headers:** `Idempotency-Key: <uuid>` required.

**Request**

```json
{
  "checkedIn": true,
  "clientAcceptedAt": "2026-11-27T09:06:00Z"
}
```

**Success `200`**

```json
{
  "Status": "Success",
  "Message": "Accepted",
  "order": {
    "orderId": "ACR148902",
    "stage": "arrived_pickup",
    "assignedDriverId": "drv_1001"
  }
}
```

**Business rules**

- Driver must be `approved` + `checked_in`.
- Order must be assigned to this driver / still offerable.
- Reject if already accepted by another driver → `409 ORDER_TAKEN`.
- Store-assigned orders: cannot radar-expire; decline rules per product (`storeAssigned`).

**Errors:** `403` not checked in; `409` conflict; `422` expired offer.

---

### DRV-API-013 — Reject order (P0)

`POST /api/driver/v1/orders/{orderId}/reject` **PROPOSED**

```json
{
  "reason": "too_far",
  "notes": ""
}
```

**Rules:** Disallow decline for store-assigned if product forbids (demo: store-assigned cannot decline). Persist rejection for audit.

---

### DRV-API-014 — Advance stage (P0)

`POST /api/driver/v1/orders/{orderId}/stage` **PROPOSED**  
Screen: `delivery/active.tsx`.

```json
{
  "toStage": "en_route",
  "lat": 23.43,
  "lng": 88.39,
  "clientEventAt": "2026-11-27T09:20:00Z"
}
```

| Field | Validation |
|-------|------------|
| `toStage` | Must be next allowed stage; never `delivered` via this API |
| Ownership | Driver must own order |
| Pickup gate | `picked_up` requires prior successful verify |

**Idempotency:** Same `toStage` when already there → `200` no-op success.

---

### DRV-API-015 — Pickup verify (P0) — **server-authoritative**

| Field | Value |
|-------|--------|
| Why backend | Local string match is insecure (`mockDeliveryServices.ts` L1–8, L292–346) |
| Method / path | `POST /api/driver/v1/orders/{orderId}/pickup/verify` **PROPOSED** |
| Screen | `src/app/delivery/pickup-scan.tsx` |

**Request**

```json
{
  "code": "MB-PICKUP-ACR148902",
  "methodHint": "qr"
}
```

| Field | Type | Required | Rules (from mock → server) |
|-------|------|----------|----------------------------|
| `code` | string | Yes | Trimmed QR payload **or** exactly 4 digits for box |
| `methodHint` | `qr`\|`box_code`\|`unknown` | No | Server decides method |

**Success**

```json
{
  "Status": "Success",
  "Message": "Pickup verified",
  "method": "qr",
  "pickupVerified": true,
  "verifiedAt": "2026-11-27T09:12:00Z"
}
```

**Errors / reasons (align mock):** `wrong_order`, `unknown_payload`, `incomplete_code`, `not_at_pickup`, `already_verified`, `missing_delivery`.

**Security:** One-time or TTL-bound codes; bind to `orderId`; reject foreign order codes; rate-limit brute force on 4-digit boxes.

---

### DRV-API-016 — Piece review (P0)

`POST /api/driver/v1/orders/{orderId}/piece-review` **PROPOSED**  
Screen: `piece-review.tsx`. Server recalculates bill — **never trust client `finalPayablePaise`**.

**Request**

```json
{
  "items": [
    {
      "id": "i902-1",
      "consentedQty": 1,
      "rejection": {
        "reason": "damaged_item",
        "notes": "Torn pack"
      }
    },
    {
      "id": "i902-2",
      "consentedQty": 2
    }
  ]
}
```

**Success — server billSnapshot**

```json
{
  "Status": "Success",
  "Message": "Piece review saved",
  "billSnapshot": {
    "status": "resolved",
    "originalCollectAmount": "₹420",
    "originalSubtotalPaise": 36000,
    "acceptedSubtotalPaise": 32000,
    "adjustmentPaise": -4000,
    "finalPayablePaise": 38000,
    "unresolvedReasons": [],
    "hasRejections": true,
    "prepaidReconciliationNeeded": false
  },
  "pieceReviewConfirmed": true
}
```

**Business rules:** `consentedQty` ∈ `[0, qty]`; if all zero → `status: all_rejected` and block successful delivery; COD + unresolved fees → `unresolved` and block payment/complete.

---

### DRV-API-017 — Payment confirm (P0)

`POST /api/driver/v1/orders/{orderId}/payment/confirm` **PROPOSED**  
Screen: `payment.tsx`. **COD amounts must come from server bill**, not client labels.

```json
{
  "mode": "cash",
  "amountPaise": 38000
}
```

| Field | Rules |
|-------|-------|
| `mode` | `cash` \| `prepaid` (exclude `demo_scan_pay` from production) |
| `amountPaise` | Must equal server `finalPayablePaise` for COD cash; mismatch → `422 AMOUNT_MISMATCH` |

**Success**

```json
{
  "Status": "Success",
  "Message": "Payment recorded",
  "payment": {
    "orderId": "ACR148902",
    "mode": "cash",
    "amountPaise": 38000,
    "writesCodLedger": true,
    "recordedAt": "2026-11-27T09:40:00Z"
  }
}
```

**Note:** Ledger write may occur here or at complete — choose one, document, keep idempotent. Demo writes COD on complete for cash (`demoOrderState.ts`).

---

### DRV-API-018 — Proof of delivery upload (P0)

`POST /api/driver/v1/orders/{orderId}/proof` **PROPOSED** (multipart)  
Min 1 / max 3 photos (`MIN_PROOF_PHOTOS`/`MAX_PROOF_PHOTOS`).

**multipart:** `photos` files (1–3), optional `capturedAt[]`.

**Success**

```json
{
  "Status": "Success",
  "Message": "Proof uploaded",
  "proofPhotoCount": 2,
  "proofConfirmed": true
}
```

---

### DRV-API-019 — Complete delivery (P0)

`POST /api/driver/v1/orders/{orderId}/complete` **PROPOSED**  
Screen: `final-review.tsx`. Headers: `Idempotency-Key` required.

```json
{
  "clientCompletedAt": "2026-11-27T09:45:00Z",
  "lat": 23.44,
  "lng": 88.40
}
```

**Server must re-run completion gates** (§2.2). On success set `stage=delivered`, write history, optionally COD collection.

**Success**

```json
{
  "Status": "Success",
  "Message": "Delivered",
  "orderId": "ACR148902",
  "stage": "delivered",
  "completedAt": "2026-11-27T09:45:01Z",
  "codCollectionId": "cod_551"
}
```

**Duplicate:** Second call with same key / already delivered → `200` with same result (`already_completed` not an error if idempotent).

---

### DRV-API-020 — Report delivery issue (P0)

`POST /api/driver/v1/orders/{orderId}/issues` **PROPOSED**  
Reasons: `customer_unavailable` | `customer_refused` | `incorrect_address` | `unable_to_contact` | `security_access` | `customer_cancellation` | `damaged_items` | `missing_items` | `store_package_issue` | `other` (`failedDelivery.ts`).

```json
{
  "reason": "customer_unavailable",
  "notes": "No answer after 2 calls",
  "action": "retry"
}
```

`action`: `retry` | `return` | `escalate` per server policy (`MAX_DELIVERY_RETRIES = 2`, `MAX_CONTACT_ATTEMPTS = 5` in demo — **confirm production numbers**).

---

### DRV-API-021 / 030 — Return flow (P0 / P1 complete)

`POST /api/driver/v1/orders/{orderId}/return` **PROPOSED**

```json
{
  "action": "start",
  "toStage": "return_initiated"
}
```

Return stages (`failedDelivery.ts`):  
`return_initiated` → `returning_to_store` → `arrived_at_store` → `handover_pending` → `return_completed`.

`POST /api/driver/v1/orders/{orderId}/return/complete` **PROPOSED (P1)**

```json
{
  "handoverConfirmed": true,
  "handoverCode": "7391"
}
```

Handover code/PIN/QR validation is **server-side** (demo comments in `failedDelivery.ts`).

---

### DRV-API-022 — History (P0)

`GET /api/driver/v1/orders/history?from=2026-11-01&to=2026-11-27&limit=50` **PROPOSED**  
Statuses: `completed` | `failed` | `returned` | `rejected`.

---

### DRV-API-023 — Earnings summary (P0)

`GET /api/driver/v1/earnings/summary?period=today` **PROPOSED**  
`period`: `today` | `week` | `month`.  
Must not confuse **driver payout** with **COD collect** amounts (demo explicitly separates them).

```json
{
  "Status": "Success",
  "Message": "OK",
  "summary": {
    "period": "today",
    "deliveredCount": 4,
    "earningsPaise": 18000,
    "codOutstandingPaise": 76000
  }
}
```

---

### DRV-API-024 / 025 — COD settlement + ledger (P0)

**GET** `/api/driver/v1/cod/ledger` **PROPOSED** — snapshot of collections/settlements/discrepancies (`codLedger.ts` shapes).

**POST** `/api/driver/v1/cod/settlements` **PROPOSED**

```json
{
  "storeId": "store-mayapur-hub-01",
  "collectionIds": ["cod_551", "cod_552"],
  "idempotencyKey": "6b1e0c2a-3d4f-4a1b-9c8d-112233445566"
}
```

**Rules:** Single store per batch; only `pending_settlement`/`collected` rows; one active handover at a time; cashier confirmation is **ops/backend** (may be separate internal API — not driver-facing). Driver sees status progress: `handover_submitted` → `cashier_confirmed` → `settled`.

**Security:** Driver cannot alter `amountPaise`; amounts frozen at collection time from server payment/complete.

---

### DRV-API-026 — Location heartbeat (P0)

`POST /api/driver/v1/location/heartbeat` **PROPOSED**  
Frontend today only opens Maps links — no `expo-location` pipeline. Ops needs server trail.

```json
{
  "lat": 23.4301,
  "lng": 88.3912,
  "accuracyMeters": 8,
  "heading": 120,
  "speedMps": 4.2,
  "orderId": "ACR148902",
  "recordedAt": "2026-11-27T09:25:00Z"
}
```

**AuthZ:** Only while `checked_in`; `orderId` optional but must be owned if present.

---

### DRV-API-027 — Push token (P0)

`POST /api/driver/v1/devices/push-token` **PROPOSED**

```json
{
  "platform": "android",
  "token": "<fcm-token>",
  "deviceId": "optional-stable-id"
}
```

Required so assignment alerts are not only local demo sound (`orderAlertSound.ts`).

---

### DRV-API-028 — Attendance (P1)

`GET /api/driver/v1/duty/attendance?month=2026-11` **PROPOSED**  
Screen: `/attendance` — replace local `shiftHistory`.

---

### DRV-API-031 — Finance transactions (P1)

`GET /api/driver/v1/finance/transactions?limit=50` **PROPOSED**  
Screen: `/partner/transactions` — optional until finance product ships; listed P1 not GO-blocking if earnings+COD exist.

---

## 5. Authorization & integrity checklist (must implement)

| Rule | Enforcement |
|------|-------------|
| Driver sees only own assignments | Filter by `driverId` on every order API |
| Cannot update another driver's delivery | 403 on ownership mismatch |
| Accept race | Transactional lock / conditional update → 409 |
| Pickup QR | Server validate + bind + expiry |
| Stage machine | Reject illegal transitions |
| Complete twice | Idempotent 200 / 409 already_completed |
| COD amounts | Server bill only; ignore client under/overpay |
| Tokens | HTTPS only; short-lived access + rotatable refresh |

---

## 6. Dependencies & implementation order

1. **001 → 002 → 004 → 003** (auth)  
2. **005 → 006 → 007** (onboarding)  
3. **008 → 009** (+ 028 P1)  
4. **010 → 011 → 012 → 013**  
5. **014 → 015 → 016 → 017 → 018 → 019**  
6. **020 → 021 → 030**  
7. **022 → 023 → 025 → 024**  
8. **026 → 027**  
9. **031** P1  

---

## 7. Backend developer action list

1. Create `/api/driver/v1` surface on `https://api.supertrading.online` (or confirm alternate host).  
2. Implement P0 contracts with `Status`/`Message` envelope and Bearer auth.  
3. Persist stage machine, pickup verification, bills, COD ledger, and idempotency keys.  
4. Provide staging driver credentials (mobile + OTP channel) — **do not commit secrets**.  
5. Confirm with product: delivery OTP policy; geofence on check-in; store-assigned decline rules; COD checkout gate.  
6. Publish Help/OpenAPI for driver routes; keep Postman collection in sync.

## 8. Frontend developer action list (for integration after APIs exist)

1. Add `EXPO_PUBLIC_API_BASE_URL` + API client (mirror customer `services/api/http.ts`).  
2. Replace `DemoSession` / `demoOrderState` / `demoDutyState` / `codLedger` with API-backed stores.  
3. SecureStore for tokens; strip `UI_PREVIEW_MODE` / admin simulate from production builds.  
4. Keep camera/Maps/`tel:` client-side; send bytes/events to APIs above.

---

## 9. Production readiness

**Verdict: NO-GO** until P0 APIs (DRV-API-001…027) are implemented, integrated, and verified on staging with preview mocks disabled.

---

## 10. Assumptions requiring confirmation

| ID | Topic | Impact |
|----|-------|--------|
| A1 | Customer delivery OTP at handoff | May add endpoint + UI |
| A2 | Check-in geofence radius / required GPS | Affects 008 validation |
| A3 | Store-assigned orders: decline allowed? | Affects 013 |
| A4 | COD must be settled before check-out | Affects 009 |
| A5 | Exact production retry limits | Affects 020 |
| A6 | Whether driver APIs stay on `/api/driver/v1` vs `/api/values/driver/...` | Naming only |
