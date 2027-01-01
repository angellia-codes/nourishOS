# NourishOS: Vendor Loading Assist

Version: 1.0 (2027-01-01)
Module: Security → Vendor Loading Assist
Collection: `vendorLoadings`
Depends on: File Storage, Notification Engine, Audit Log

## 1. Purpose

Photo proof of each vendor or supplier coming in and going out. Until 2027-01-01 this was the "Vendor / supplier assist" section of the Security Shift Report (`security-shift-report.md`). Reports filed before then keep their vendor entries and still show them; nothing was copied over.

## 2. Screens

| Route | Screen |
|---|---|
| `/security/vendor-loading` | Newest 100 vendors, all outlets, marked "Waiting for vendor out" or "Submitted" |
| `/security/vendor-loading/new` | Form, built for a phone |
| `/security/vendor-loading/:loadingId` | The record, with the vendor out step while it is open |

## 3. Fields

| Field | Options | Rule |
|---|---|---|
| Outlet | Nourish Ungasan, Nourish Uluwatu, Nourish Berawa | Required. Defaults to the guard's outlet |
| Vendor / supplier | Water, Gas, Waste, Pest Control, Other (typed) | Required, one per record |
| Vendor in | 1 to 3 photos | Required |
| Vendor out | 1 to 3 photos | Can be added later |
| Notes | Text | Optional, one for each time the record is saved |

Photos are camera only on phones, and stamped with the outlet, "Vendor in" or "Vendor out" with the vendor's name, the WITA time, and the uploader's name and position. The outlet and vendor can't be changed while stamped photos exist.

## 4. Saving

`submitVendorLoading` creates the record as `vendorIn`, or as `completed` when the vendor out photo is already there. `recordVendorOut` completes an open record; any guard who can submit may do it, because the vendor can leave on the next shift. The button reads "Submit report" once there is a vendor out photo. Each writes an audit entry and notifies everyone whose role has the Read tick (§5) plus superAdmin, at every outlet, except the guard who did it: vendor in shows in the app only, and the submitted report also goes to phones. The phone text never shows a typed vendor name. There is no approval, and a saved step can't be edited.

## 5. Access

The same permissions as Security Shift Reports, `securityShiftReports.submit` and `securityShiftReports.read`, so roles already set up need no new ticks. Settings lists them as "Security Shift Reports & Vendor Loading".
