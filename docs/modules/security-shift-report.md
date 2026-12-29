# NourishOS: Security Shift Report

Version: 1.0 (2026-12-29)
Module: Security → Shift Reports
Collection: `securityShiftReports`
Depends on: File Storage, Notification Engine, Audit Log

## 1. Purpose

The guard's own report for one shift: what the areas looked like, which vendors came, the state of the fire extinguishers, and the employee check. It is separate from the outlet's Opening/Closing Shift Report (Operations) and does not replace the monthly fire extinguisher round (`fire-extinguisher.md`).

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
| Vendor / supplier assist | Water, Gas, Waste, Pest Control, Other (typed) | Optional, repeatable, each with a photo or a note |
| Fire extinguisher condition | none | Optional photos and notes |
| Employee check | none | Optional photos and notes |

Each part takes up to 3 photos, camera only on phones. Each photo is stamped with the outlet, what it shows, the WITA time, and the uploader's name and position. An outlet, area or vendor can't be changed while photos stamped with it exist.

## 4. Submitting

`submitSecurityShiftReport` saves the report, writes an audit entry and sends General Managers an informational notification. Reports have no draft or approval, and can't be edited afterwards. A shift can have more than one report, since more than one guard can be on duty.

## 5. Access

| Action | Who |
|---|---|
| Submit | Holders of `security.create`: Security, Security Guard, and superAdmin |
| Read | Security, Security Guard, HR Manager, HR General Admin, General Manager, Director, superAdmin |
