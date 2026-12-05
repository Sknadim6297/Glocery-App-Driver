# Single-store Drivers.StoreId — backend change required

## Live API audit (2026-04-05)

Published Help catalog (`https://api.supertrading.online/Help`) lists **no**:

- `GET/POST …/stores`
- driver self-assign store
- admin driver↔store assignment endpoint callable from the driver app

Confirmed driver onboarding/duty surfaces:

| Method | Path | Store assignment? |
|--------|------|-------------------|
| POST | `/api/driver/v1/registration` | Confirmed body: `action`, `fullName`, `dateOfBirth`, `gender`, `vehicleType`, `vehicleRegistrationNumber`, `address` — **no StoreId field** |
| GET | `/api/driver/v1/me` | Returns `StoreId` (live: **null** for approved `DRV5B8B3C19D7C3`) |
| POST | `/api/driver/v1/duty/check-in` | Requires `storeId` + GPS; must match assigned store |

Customer products (`GET /api/values/products?company=8787888888`) expose `CompanyId=8787888888` and **no StoreId**. CompanyId must not be used as StoreId.

Postman/`store-mayapur-hub-01` and test fixture `156974` are **not** verified live StoreIds.

## Exact backend change

1. Identify the real Mayapur Bazaar row in `Stores` (or equivalent) — e.g. `SELECT StoreId, Name FROM Stores` for the single live store. Call this `@DefaultStoreId`.
2. On **admin approval** of a driver (preferred) **and/or** registration `action=submit` for this tenant, persist:

```sql
UPDATE Drivers
SET StoreId = @DefaultStoreId
WHERE DriverId = @DriverId
  AND (StoreId IS NULL OR StoreId = 0);
```

3. Ensure `GET /api/driver/v1/me` serializes that column as `StoreId` (or nested `assignedStore.storeId`).
4. One-time fix for existing approved driver:

```sql
UPDATE Drivers
SET StoreId = @DefaultStoreId
WHERE DriverId = 'DRV5B8B3C19D7C3';
```

5. Optional later: publish `GET /api/driver/v1/stores` for multi-store; **not required** for single-store if approval always sets StoreId.

## Driver app behavior (until backend lands)

- No store picker; no CompanyId fallback; no hardcoded StoreId.
- Duty check-in calls live `POST /duty/check-in` only when `/me` returns a non-null StoreId.
- After check-in Success + `/me` duty checked-in → dashboard Waiting for Orders + 20s assignment poll.
- Admin order assignment / Accept / Reject unchanged.
