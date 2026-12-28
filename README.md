# Nsaa

A learning management system for international schools that shows where each child's learning breaks down and what to teach first. "Nsaa" is a working name.

## What it does

| Who | Can |
| --- | --- |
| Administrator | Add people one by one or from a spreadsheet, add courses, set terms and the timetable, bill school fees and record payments, send permission slips to the whole school, run clubs and the library, see the whole school on one page, give the school its own name, crest, motto and colours, copy a course for a new class or year, link parents to children, reset passwords, post to the whole school, and do anything a teacher can |
| Teacher | Build units and lessons, share files, set and mark assignments (with rubrics) and quizzes, run polls, praise children with merits, send permission slips, open times for parents to book, see which children need a hand and why, make flashcards, play a quiz live with the whole class, read daily check-ins, lend books, check who may collect a child, award printable certificates, weigh and export grades, lead discussions, take attendance, use the gap map, write and approve report comments |
| Student | Follow lessons, hand in text and files, take timed quizzes, see grades, progress and their timetable, vote in polls, watch their own cloth and their class's cloth grow with each merit, join live quizzes from a phone, say how they feel each day or ask to talk to an adult, keep a showcase of their best work, practise flashcards that come back when they are hard, save lessons to read without internet, join discussions, message their teachers, take the fractions gap check |
| Parent | See their own children's grades, skills, marks, attendance, merits, term report cards and school fees, sign permission slips, book meetings, report absences, choose who may collect their child, sign up for clubs, follow the calendar, and message teachers and the office |

The gap map covers Maths in Grades 4 to 6. Other subjects and grades have everything else.

Children can message only their own teachers, never each other. Teachers can close discussions and remove replies.

## Run it

You need Node.js 22 or later and PostgreSQL 16 or later.

1. Create two databases, one for the app and one whose name ends in `_test`.
2. Copy `.env.example` to `.env` and set both addresses.
3. Run:

```bash
npm install
npm run db:migrate
npm run db:seed
npm run dev
```

Open http://localhost:3000 and sign in as `admin@demo.example`, `teacher@demo.example`, `parent@demo.example`, `ama@demo.example` or `leila@demo.example`. The password is `demo-password`.

`db:seed` rebuilds only the practice school. To create a real one:

```bash
npm run school:create -- "School name" "Admin name" admin@school.example
```

`npm test` wipes and refills the test database. After changing `src/db/schema.ts`, run `npm run db:generate` and then `npm run db:migrate`.

## Put it online

This puts a practice school of made-up people on the internet with [Render](https://render.com).

[Set it up on Render](https://dashboard.render.com/blueprint/new?repo=https%3A%2F%2Fgithub.com%2FCodesOnCodes%2FLMS)

1. Sign in to Render with GitHub and open the link above.
2. When it asks for `DEMO_PASSWORD`, choose one with at least 12 characters. Everyone in the practice school signs in with it.
3. Apply, wait for the first build, and open the address Render gives you.

Every restart wipes and rebuilds the practice school, so its dates stay current. To refresh it, restart the service in Render. On the free plan the site sleeps when no one uses it, takes about a minute to wake, and starts fresh each time. The free database expires after 30 days.

For a real school, use paid plans with database backups, remove `DEMO_PASSWORD`, and work through "Before a real school uses it" below. Create the school with `npm run school:create`.

## Where things are

- `src/lib/access.ts` decides who may see a class or a child. Every page and action must go through it.
- `src/app/actions.ts`, `course-actions.ts`, `school-actions.ts`, `family-actions.ts`, `life-actions.ts`, `live-actions.ts` and `care-actions.ts` hold every change to data.
- `src/lib/contacts.ts` decides who may message whom.
- `src/lib/quiz.ts` and `grades.ts` hold quiz marking and the overall grade.
- `src/components/cloth.tsx` weaves each course's cover from its id.
- `src/lib/skills.ts`, `gaps.ts` and `check.ts` hold the skills, the gap logic and the gap check.
- `src/components/merit.tsx` weaves a child's cloth, one strip for each merit.
- `src/lib/watch.ts` holds the rules for who needs a hand. Families and students never see that list.
- `src/lib/live.ts` decides what each person sees in a live quiz. Phones ask for news about once a second, so it needs no extra server. The right answer is never sent until a question closes, and a quiz still open for marks can't be played.
- `src/lib/themes.ts` holds the colour sets a school can choose from. A test checks that each is easy to read.
- `src/lib/pickup.ts` decides who may collect a child. Linked parents always may, so remove the link if a court or the family says otherwise.
- `public/sw.js` and `public/offline.html` show saved lessons without internet. Only lesson text is kept on the device, and signing out clears it.
- `src/lib/slips.ts` decides who a permission slip is for.
- `src/lib/fees.ts` decides who may see a fee. Money is stored in whole pesewas, and payments are cancelled, never deleted.
- `demo/index.html` is the separate sales demo.

## Before a real school uses it

- Have a Cambridge maths specialist review the skills and questions.
- Host it with HTTPS and daily database backups, and test a restore.
- Register with Ghana's Data Protection Commission, and agree a privacy notice, parental consent and how long records are kept.
- Ask a lawyer whether a typed name is enough for the permissions the school needs.
- Agree who reads the daily check-ins, how often, and what they do if a child may be at risk. Link it to the school's child protection policy.
- Agree the pick-up routine with the school, including what staff do when the site is down.
- Get an independent security review.

Uploaded files are kept in the database and are not scanned for viruses.

Not built yet: email or WhatsApp messages, paying fees online, wikis, live chat, video calls and password reset by email. The office records payments that families make in the usual ways.
