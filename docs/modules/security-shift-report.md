# NourishOS: Security Shift Report

Version: 1.1 (2027-01-01)
Module: Security → Shift Reports
Collection: `securityShiftReports`
Depends on: File Storage, Notification Engine, Audit Log

## 1. Purpose

The guard's own report for one shift: what the areas looked like, the state of the fire extinguishers, and the employee check. It is separate from the outlet's Opening/Closing Shift Report (Operations) and does not replace the monthly fire extinguisher round (`fire-extinguisher.md`).

## 2. Screens

| Route | Screen |
|---|---|
| `/security/shift-reports` | Newest 100 reports, all outlets |
| `/security/shift-reports/new` | Form, built for a phone |
| `/security/shift-reports/:reportId` | Read-only report |

## 3. Fields

| Field | Options | Rule |
|---|---|---|
| Outlet | Nourish Ungasan, Nourish Uluwatu, Nourish Berawa | Required. Defaults to the guard's outlet |
| Shift | Morning, Middle, Afternoon, Night | Required |
| Area situation | Restaurant, Parking, Water Tank | At least one, each once, each with a photo or a note |
| Fire extinguisher condition | Type, from the Fire Extinguishers page: Dry Powder, CO₂, Foam, Wet Chemical | Optional, repeatable, each with a photo or a note |
| Employee check | none | Required: a photo or a note |

Each part takes up to 3 photos, camera only on phones. Each photo is stamped with the outlet, what it shows, the WITA time, and the uploader's name and position. Vendors moved to their own page on 2027-01-01 (`vendor-loading-assist.md`); reports filed before then still show theirs. An outlet, area or extinguisher type can't be changed while photos stamped with it exist.

## 4. Submitting

`submitSecurityShiftReport` saves the report, writes an audit entry and sends General Managers an informational notification. Reports have no draft or approval, and can't be edited afterwards. A shift can have more than one report, since more than one guard can be on duty.

## 5. Access

Set per role in Settings → Roles & Permissions, under "Security Shift Reports & Vendor Loading" (`vendor-loading-assist.md` uses the same two). superAdmin always has both.

| Permission | Allows | Default roles |
|---|---|---|
| `securityShiftReports.submit` | Filing a report | Security, Security Guard |
| `securityShiftReports.read` | Opening the list and reports | Security, Security Guard, HR Manager, HR General Admin, General Manager, Director |

Submit is checked by the callable and Read by `firestore.rules`, both against the live role document, so a change applies without signing in again. The defaults only apply to a role document created after this shipped; existing roles have to be ticked by hand or synced.
