# User acceptance test (UAT) form

The UAT form is a Google Form that is built by Google Apps Script.

1. `uat-form-create.gs` creates a new form and a linked response spreadsheet (run `createUatForm`).
2. `uat-form-update.gs` rebuilds an existing form with multiple-choice answers and links a new response tab (run `updateUatForm`).
   Put the form ID and the sheet ID at the top of the file first. **Running it deletes all existing responses.**

How to run: open https://script.google.com, create a project, paste the file, choose the function and click Run.

The form records, for each participant: role, the result and time band of tasks T1–T10, the ten SUS statements
(Brooke, 1996), three feedback checklists and overall satisfaction. The results go into Table 6 of the AITCS paper
and Section 5.4 (Table 5.3) of the full report.
