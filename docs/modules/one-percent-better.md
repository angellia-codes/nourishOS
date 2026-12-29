# NourishOS: 1% Better Every Day

Version: 1.0 · Date: 2026-12-29 · Module: Documents (`/documents/one-percent-better`)
Content source: Angel's "1% Better Every Day – 30-Day Calendar" sheet, tab "Jan 27"

## 1. Purpose

One small saving habit a day, as a poster every employee sees. The posters collect into a book that looks and turns like Nourish's Bible.

## 2. Decisions

| # | Decision | Outcome |
|---|---|---|
| D1 | Who uploads | Super Admin, Jr. HR Manager (`hrManager`), HR & General Admin (`hrGeneralAdmin`). No approval step. |
| D2 | Posting | One post per day. Today or an earlier day only, because publishing notifies everyone at once. |
| D3 | Corrections | A post can be edited or removed. Neither notifies anyone. A removed day can be published again. |
| D4 | Text | The form is filled in from the content calendar when it has that day. Topic is required in both languages; an empty Indonesian line shows English. |

## 3. Access

Every signed-in user reads. `dailyImprovement.publish` covers publish, edit and remove, checked in each callable. Clients never write.

## 4. Data

`dailyImprovements/{YYYY-MM-DD}`: `date`, `category`, `audience`, `topic`, `doThis`, `avoid`, `impact` (`{en, id}` each), `posterFileId`, `posterPath`, `publishedAt`, `publishedBy` and the base fields. The poster goes through File Storage (`documents/dailyImprovement/{date}`), resized on the device to a JPEG of at most 1600 px. The server only accepts a file uploaded for that same day.

## 5. Publishing

`publishDailyImprovement` writes the post, then sends an in-app notification to every active user, with the topic in both languages and a link to the page. `updateDailyImprovement` and `deleteDailyImprovement` (soft delete) are silent. All three are in the audit log.

## 6. The book

One month is one volume: contents, then the poster on the left and Do / Don't / Why it matters on the right (one page at a time on phones). It opens on the newest post, or on `?date=`. The cover plays on the first open of the day.

## 7. Dashboard

The newest post is the first card on every role's dashboard.

## 8. Not built

- Scheduling a post ahead of its day.
- WhatsApp delivery of the daily post.
- Calendar text beyond January 2027: add it to `contentCalendar.ts`, or type it in the form.
