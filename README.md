# Nsaa

A learning management system for international schools that shows where each child's learning breaks down and what to teach first. "Nsaa" is a working name.

## What it does

| Who | Can |
| --- | --- |
| Administrator | Add people and classes, link parents to children, reset passwords, post to the whole school, and do anything a teacher can |
| Teacher | Post lessons, set and mark work, take attendance, use the gap map, record evidence, write and approve report comments |
| Student | Read lessons, hand in work, see marks and progress, take the fractions gap check |
| Parent | See their own children's skills, marks, attendance and approved reports |

The gap map covers Maths in Grades 4 to 6. Other subjects and grades have everything else.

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

On a real system, skip `db:seed` and create the school instead:

```bash
npm run school:create -- "School name" "Admin name" admin@school.example
```

`npm test` wipes and refills the test database. After changing `src/db/schema.ts`, run `npm run db:generate` and then `npm run db:migrate`.

## Where things are

- `src/lib/access.ts` decides who may see a class or a child. Every page and action must go through it.
- `src/app/actions.ts` holds every change to data.
- `src/lib/skills.ts`, `gaps.ts` and `check.ts` hold the skills, the gap logic and the gap check.
- `demo/index.html` is the separate sales demo.

## Before a real school uses it

- Have a Cambridge maths specialist review the skills and questions.
- Host it with HTTPS and daily database backups, and test a restore.
- Register with Ghana's Data Protection Commission, and agree a privacy notice, parental consent and how long records are kept.
- Get an independent security review.

Not built yet: file uploads, email or WhatsApp messages, password reset by email, bulk import, terms and timetables, and payments.
