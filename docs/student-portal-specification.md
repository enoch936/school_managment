# Student Portal Master Specification

This document is a binding product requirement for the Student role. The Student Portal is a complete digital campus experience, not a dashboard that only shows grades and attendance. It must let students manage academic life, communicate with teachers, participate in school activities, access learning materials, track performance, request assistance, and exercise their rights within the school.

No capability in this specification may be presented as available until it is implemented against authoritative backend records and protected server-side. Visible but unbuilt actions must be explicitly labeled as planned.

## Non-negotiable rules

- The Student Portal must not be an independent application with copied academic data. It consumes the same authoritative records used by teachers, registrars, examination officers, and administrators.
- One record, different permissions: teachers grade and comment, examination officers moderate, approve, publish, and authorize revisions, students view their own published result and appeal, parents view authorized published information.
- Students never edit official grades, official attendance, protected profile records, confidential health records, or unpublished examinations.
- Students never access other students' identifiable private records.
- Student analytics must not expose other students' identifiable academic records.
- Teachers and examination officers control publication of results, answer keys, and marked scripts.
- Every request, appeal, vote, message, payment view, and document request must be tenant-scoped and relationship-authorized on the server.
- Administrative investigators may investigate reported abuse through controlled workflows without routine access to private student-teacher conversations.

## 1. Academic dashboard

The personalized dashboard must surface:

- Current academic year, semester, grade, class, and section.
- Overall academic performance and GPA where applicable.
- Subject-by-subject performance.
- Attendance percentage and absence records.
- Upcoming examinations.
- Upcoming assignments and deadlines.
- Today's class schedule.
- Recently published results.
- Unread teacher messages.
- School announcements.
- Upcoming school events.
- Pending student requests and appeals.
- Outstanding tasks and academic warnings.
- Academic progress compared with previous terms.

Quick actions: view timetable, view results, submit assignment, contact teacher, view attendance, report a problem, appeal a result.

## 2. Timetable and schedule management

Students can view daily, weekly, and monthly timetables with subject name, teacher, classroom, start/end time, and period number. They can see room changes, canceled classes, substitute teachers, examination schedules, assignment deadlines, timetable downloads/prints, personal calendar additions, schedule-change notifications, and special examination-week schedules.

Advanced requirements: detect timetable conflicts, display free periods, show remaining time until the next class, show completed and remaining classes today, and support rotating or alternative timetables.

## 3. Examination and results management

Students can view only their authorized results: examinations, quizzes, assignments, midterms, finals, practical examinations, continuous assessment, subject totals, semester and annual results, GPA/cumulative GPA where applicable, grading scales, grade descriptions, multi-semester progress, report cards, and authorized transcripts.

Every subject result must show a transparent mark breakdown with assessment, mark, weight, and total so students understand exactly how the final grade was calculated.

### Marked examination papers

When released by a teacher or examination officer, students can view completed examination papers, submitted answers, permitted correct answers, teacher corrections and annotations, marks per question, explanations and feedback, page-by-page marked scripts, authorized PDF downloads, incorrect and partially correct answers, comparisons between original responses and teacher evaluation, review feedback, and the marking rubric.

Unreleased examinations and answer keys are prohibited.

## 4. Grade appeals and academic complaints

Students have a formal, traceable appeals workflow. A student can open a published result, select a question or overall result, submit a reason, attach supporting documents, send the appeal to the teacher or examination office, receive a reference number, track status, communicate with the assigned reviewer, and receive a final decision with explanation.

Statuses: Draft, Submitted, Under teacher review, Forwarded to examination officer, Under administration review, Approved, Rejected, More information requested, Closed.

Categories: incorrect examination marking, incorrect attendance record, missing examination mark, incorrect assignment mark, unfair grading, examination irregularity, timetable conflict, enrollment error, disciplinary decision, unfair treatment, and other academic complaints.

The system must preserve original grade, revised grade, reason for change, reviewer, approval, and timestamp. Published academic results must never be silently overwritten.

## 5. Teacher communication and private messaging

Students can view assigned subject teachers, open separate conversations, send private messages, ask about lessons/assignments/results, request assistance, share permitted documents and images, receive feedback, view history, search conversations, receive notifications, see delivery/read state, and report inappropriate communication.

Advanced: subject-specific conversations, office hours, teacher discussion sessions, scheduled consultations, subject group discussions, subject announcements, pinned messages, attachments, and voice messages when enabled by policy.

Students may privately contact only teachers authorized to teach or support them unless school policy permits broader contact. Abuse reports use safeguarding workflows.

## 6. Class representative communication

Each class or section may have an elected class representative with a dedicated channel for classmates and authorized teachers.

Students can identify the representative, message them, join class discussions, view class announcements, submit concerns, report classroom problems, suggest improvements, vote in class polls, submit questions for class meetings, receive updates, and request escalation to a teacher or administrator.

Representatives can share approved announcements, collect feedback, organize class meetings, communicate common concerns, forward issues, request schedule clarification, report facility problems, and coordinate approved activities.

Representatives must not change grades, edit attendance, access confidential records, view private student-teacher conversations, discipline students, or exercise administrative permissions.

## 7. Assignments and homework

Students can view assignments by subject, instructions, deadlines, and learning materials; submit homework; upload permitted PDF, Word, image, and other files; write answers directly; save drafts; edit before deadline or when permitted; request extensions; view confirmation and history; see late status; receive feedback; view marks and rubrics; resubmit when permitted; and ask questions.

Advanced: deadline reminders, submission version history, governed similarity reports, progress tracking, group collaboration, and offline draft synchronization.

## 8. Learning materials and digital library

Students can access authorized subject notes, PDF textbooks, teacher documents, slides, recorded lessons, educational videos, reading materials, references, practice questions, released previous papers, learning links, and subject collections.

Advanced: bookmarks, personal notes, PDF highlighting, search, completion tracking, permitted downloads, resume-from-page, recommendations, and organization by subject, topic, and chapter.

## 9. Attendance and punctuality

Students can view daily and period-by-period attendance, present/absent/late/excused records, monthly calendars, percentages, authorized absence reasons, notifications, correction requests, explanations, supporting documents, correction tracking, and teacher-approved corrections.

Advanced: warning thresholds, personal statistics, trends, automatic absence notifications, and appeal history. Students never directly edit official attendance records.

## 10. Events, activities, and school calendar

Students see only authorized events: school-wide, class, examination, competitions, sports, cultural events, graduation, clubs, student council, invited parent meetings, workshops, seminars, field trips, holidays, closures, and special announcements.

Each event can include name, description, date/time, location, audience, organizer, requirements, registration deadline, seats, materials, attachments, and attendance requirements. Students can register, cancel where permitted, receive reminders, and view updates.

Visibility may be school-wide, campus, class, grade, club, selected students, or role-specific. Private administrative events remain hidden.

## 11. Student clubs and extracurricular activities

Students can browse clubs, view descriptions and leaders, apply to join, view membership status, contact supervisors, view meeting schedules, participate in activities, register for competitions, view achievements, submit proposals, and receive announcements.

Examples: programming, science, mathematics, cybersecurity, sports, debate, art and culture, environmental, and entrepreneurship clubs.

## 12. Student profile and personal records

Students can view their own student ID, picture, full name, student number, class and section, academic year, enrollment status, authorized contact details, permitted guardian information, permitted emergency contacts, academic history, school documents, certificates, and achievements.

Students may request updates to personal information but cannot independently modify protected official records.

## 13. Student requests and administrative services

A centralized service desk handles requests for student ID replacement, enrollment verification, certificates, transcripts, recommendation letters, class transfers, subject changes, leave, examination accommodation, document corrections, lost and found, library help, transport changes, and general support.

Every request has a reference number, submission date, category, description, documents, department, status, reviewer comments, decision, and completion date.

## 14. Student finance and payments

Subject to school policy and age, students can view assigned fees, invoices, paid amounts, outstanding balances, payment history, receipts, deadlines, scholarships, submit fee inquiries, request payment plans, and request fee waivers where permitted.

Parents or guardians may control payment actions. Students must not access confidential guardian financial information.

## 15. Library and borrowing

Students can search the catalog, view available books and descriptions, check borrowing eligibility, reserve books, view loans and return deadlines, request renewals, view borrowing history, receive overdue reminders, view authorized fines, and report lost or damaged books.

## 16. Transport and school safety

Where enabled, students can view assigned vehicle and route, pickup/drop-off locations, transport schedule, authorized driver information, route-change notifications, submit transport requests, report issues, and view approved transport announcements.

Live vehicle location is allowed only where school policy, consent, and student safety requirements permit it.

## 17. Student wellbeing and support

Students can contact authorized counselors, request confidential appointments, report bullying, harassment, discrimination, and safety concerns, request academic support, contact support staff, and follow defined emergency procedures. Non-confidential request status may be tracked.

Sensitive counseling records must never appear in ordinary dashboards or be accessible to classmates or class representatives.

## 18. Student participation and governance

Capabilities include student council, student elections, class representative elections, approved polls, feedback surveys, anonymous feedback where enabled, improvement suggestions, committee participation, event proposals, club leadership applications, and voting on permitted activities.

Voting must enforce eligibility, prevent duplicate votes, and protect ballot secrecy where elections require it.

## 19. Notifications and personal communication center

Students receive notifications for teacher messages, class announcements, assignments, deadlines, exam schedules, published results, grade revisions, attendance updates, appeal decisions, request changes, event invitations, timetable changes, library reminders, closures, and important administrative announcements.

Capabilities: read/unread state, preferences, push notifications, email where enabled, in-app notifications, quiet hours, and history.

## 20. Personal academic analytics

Students can analyze their own subject performance, progress over time, semester averages, grade distribution, strongest subjects, subjects needing improvement, assignment completion rate, attendance/performance relationship, examination trends, goals, and graduation progress.

Advanced: study recommendations, study-time planner, revision calendar, practice-test recommendations, learning objectives, performance alerts, and goal tracking. Other students' identifiable academic records must never be exposed.

## 21. Student portal navigation

Required navigation groups:

- **Personal:** Dashboard, My Profile, My Calendar, Notifications, Inbox & Messages.
- **Academics:** My Timetable, My Subjects, Assignments & Homework, Learning Materials, Examinations, My Results & Grades, Marked Exam Papers, Attendance, Academic Performance.
- **Community:** My Class & Representative, Class Discussion, School Events, Clubs & Activities, Student Council & Elections.
- **Services & Support:** Appeals & Complaints, Requests & Applications, Counseling & Support, My Fees & Payments, Library, Transport, Certificates & Documents.
- **Settings & Privacy.**

Navigation must reflect the active academic year and enrollment, and hidden actions must come from server-authoritative permissions.

## 22. Student permission matrix

| Function | Student permission |
| :--- | :--- |
| View personal timetable | Allowed |
| View authorized events | Allowed |
| View own results | Allowed when published |
| View marked exam papers | When released |
| View answer keys | When released |
| Submit assignments | Allowed |
| Edit submitted assignments | Before deadline or when permitted |
| Message assigned teachers | Allowed |
| Message class representative | Allowed |
| Participate in class discussions | Allowed |
| Appeal examination results | Allowed |
| Appeal attendance | Allowed |
| Edit official grades | Prohibited |
| Edit official attendance | Prohibited |
| View other students' private results | Prohibited |
| Access unreleased examinations | Prohibited |
| Approve own appeals | Prohibited |
| View restricted health records | Prohibited |
| Request official documents | Allowed |
| Change protected profile information | Request only |

## 23. Advanced capabilities

1. **Personal Academic Workspace:** subjects, notes, assignments, goals, deadlines, and academic history.
2. **Academic Dispute Resolution:** formal workflow for marks, attendance, discipline, and administrative errors.
3. **Digital Exam Review Room:** secure page-by-page marked paper viewer with annotations, question marks, and explanations.
4. **Student Representation System:** representatives, council, elections, feedback, and communication channels.
5. **Academic Early-Warning System:** authorized performance and attendance indicators identify students needing support.
6. **Personal Learning Planner:** revision, homework, examinations, and study objectives.
7. **Student Digital Portfolio:** projects, achievements, certificates, competitions, and activities.
8. **Student Service Desk:** complaints, appeals, document requests, and administrative assistance.
9. **Transparent Academic History:** grade history, attendance corrections, published results, and authorized record changes.
10. **Digital Student Identity:** student ID card with secure QR verification that does not expose private information.

## 24. Architecture requirement

The Student Portal consumes authoritative records from the examination, attendance, assignment, timetable, communication, finance, document, library, transport, and student information systems. It must not maintain a separate copy of academic truth.

Publication state, release permissions, reviewer decisions, and audit history belong to the authoritative record. Student-facing pages are permissioned projections of those records.

The next role specification to define is the Teacher Portal, because teacher permissions and workflows determine how many student capabilities can function end to end.
