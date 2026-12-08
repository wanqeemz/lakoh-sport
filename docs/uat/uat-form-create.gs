/**
 * Lakoh Sport - User Acceptance Test form builder.
 * Paste into https://script.google.com (New project), then Run > createUatForm.
 * It creates a Google Form and a linked response spreadsheet in your Drive,
 * and writes both links to the execution log.
 */
function createUatForm() {
  var form = FormApp.create('Lakoh Sport - User Acceptance Test');
  form.setDescription(
    'Thank you for taking part in this test of the Lakoh Sport system. ' +
    'No personal data is collected; you are identified only by a participant code.\n' +
    'Terima kasih kerana menyertai ujian sistem Lakoh Sport. ' +
    'Tiada data peribadi dikumpul; anda dikenal pasti melalui kod peserta sahaja.'
  );
  form.setCollectEmail(false);
  form.setProgressBar(true);
  form.setConfirmationMessage('Thank you! / Terima kasih!');

  var nonNegative = FormApp.createTextValidation()
    .setHelpText('Enter the time in seconds (number only).')
    .requireNumberGreaterThanOrEqualTo(0)
    .build();

  // ---------- Section 1: participant ----------
  form.addTextItem()
    .setTitle('Participant code / Kod peserta')
    .setHelpText('Given by the facilitator, e.g. C1, C2, S1. / Diberi oleh fasilitator.')
    .setRequired(true);

  form.addCheckboxItem()
    .setTitle('Consent / Persetujuan')
    .setChoiceValues(['I agree to take part in this test and for my anonymous answers to be used in the project report. / Saya bersetuju menyertai ujian ini dan jawapan tanpa nama saya digunakan dalam laporan projek.'])
    .setRequired(true);

  var role = form.addMultipleChoiceItem()
    .setTitle('Role in this test / Peranan dalam ujian ini')
    .setRequired(true);

  // ---------- Section 2: customer tasks ----------
  var customerPage = form.addPageBreakItem()
    .setTitle('Customer tasks / Tugasan pelanggan')
    .setHelpText('Filled in by the facilitator while observing. For each task, record the result and the time in seconds. / Diisi oleh fasilitator semasa memerhati.');

  var customerTasks = [
    'Task 1: Register and verify an account',
    'Task 2: Find a jersey and add it to the cart',
    'Task 3: Check out and pay for the order (Stripe test card)',
    'Task 4: Design a jersey in the 3D designer',
    'Task 5: Book the football field for two hours',
    'Task 6: Check the order and download the invoice'
  ];
  addTasks(form, customerTasks, nonNegative);

  // ---------- Section 3: staff tasks ----------
  var staffPage = form.addPageBreakItem()
    .setTitle('Staff tasks / Tugasan staf')
    .setHelpText('Filled in by the facilitator while observing. Tasks 8 and 10 need the sales administrator (ADMIN) account. / Diisi oleh fasilitator semasa memerhati.');

  var staffTasks = [
    'Task 7: Add a product with stock',
    'Task 8: Update an order to Shipped',
    'Task 9: Reply to a live chat message',
    'Task 10: Download the monthly sales report'
  ];
  addTasks(form, staffTasks, nonNegative);

  // ---------- Section 4: SUS ----------
  var susPage = form.addPageBreakItem()
    .setTitle('System Usability Scale (SUS)')
    .setHelpText('Answered by the participant. Rate each statement from 1 (strongly disagree) to 5 (strongly agree). / Dijawab oleh peserta. 1 = sangat tidak setuju, 5 = sangat setuju.');

  var sus = [
    ['I think that I would like to use this system frequently.', 'Saya rasa saya ingin menggunakan sistem ini dengan kerap.'],
    ['I found the system unnecessarily complex.', 'Saya dapati sistem ini rumit tanpa sebab.'],
    ['I thought the system was easy to use.', 'Saya rasa sistem ini mudah digunakan.'],
    ['I think that I would need the support of a technical person to be able to use this system.', 'Saya rasa saya memerlukan bantuan orang teknikal untuk menggunakan sistem ini.'],
    ['I found the various functions in this system were well integrated.', 'Saya dapati pelbagai fungsi dalam sistem ini disepadukan dengan baik.'],
    ['I thought there was too much inconsistency in this system.', 'Saya rasa terdapat terlalu banyak ketidakkonsistenan dalam sistem ini.'],
    ['I would imagine that most people would learn to use this system very quickly.', 'Saya rasa kebanyakan orang akan belajar menggunakan sistem ini dengan cepat.'],
    ['I found the system very cumbersome to use.', 'Saya dapati sistem ini sangat menyusahkan untuk digunakan.'],
    ['I felt very confident using the system.', 'Saya berasa sangat yakin menggunakan sistem ini.'],
    ['I needed to learn a lot of things before I could get going with this system.', 'Saya perlu belajar banyak perkara sebelum boleh mula menggunakan sistem ini.']
  ];
  sus.forEach(function (s, i) {
    form.addScaleItem()
      .setTitle('SUS ' + (i + 1) + '. ' + s[0])
      .setHelpText(s[1])
      .setBounds(1, 5)
      .setLabels('Strongly disagree', 'Strongly agree')
      .setRequired(true);
  });

  // ---------- Section 5: feedback ----------
  form.addPageBreakItem().setTitle('Feedback / Maklum balas');
  form.addParagraphTextItem().setTitle('What did you like most about the system? / Apa yang paling anda suka?');
  form.addParagraphTextItem().setTitle('What problems did you face? / Apakah masalah yang anda hadapi?');
  form.addParagraphTextItem().setTitle('What should be improved? / Apa yang perlu ditambah baik?');

  // ---------- Branching ----------
  role.setChoices([
    role.createChoice('Customer / Pelanggan', customerPage),
    role.createChoice('Staff - sales admin', staffPage),
    role.createChoice('Staff - sales administrator', staffPage)
  ]);
  // Customers skip the staff section and go straight to the SUS.
  staffPage.setGoToPage(susPage);

  // ---------- Response spreadsheet ----------
  var ss = SpreadsheetApp.create('Lakoh Sport - UAT responses');
  form.setDestination(FormApp.DestinationType.SPREADSHEET, ss.getId());

  Logger.log('Form (edit):    ' + form.getEditUrl());
  Logger.log('Form (share):   ' + form.getPublishedUrl());
  Logger.log('Responses sheet: ' + ss.getUrl());
}

function addTasks(form, tasks, validation) {
  tasks.forEach(function (t) {
    form.addSectionHeaderItem().setTitle(t);
    form.addMultipleChoiceItem()
      .setTitle(t + ' - result')
      .setChoiceValues(['Completed without help', 'Completed with help', 'Not completed'])
      .setRequired(true);
    form.addTextItem()
      .setTitle(t + ' - time (s)')
      .setValidation(validation)
      .setRequired(true);
    form.addTextItem()
      .setTitle(t + ' - notes (optional)');
  });
}
