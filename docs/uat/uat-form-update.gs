/**
 * Lakoh Sport - UAT form, version 2 (multiple-choice answers).
 * Rebuilds the EXISTING form (same links) and starts a new response tab.
 * Paste into the same Apps Script project (replace all), then Run > updateUatForm.
 */
var FORM_ID = 'PASTE_FORM_ID_HERE';     // from the form edit URL
var SHEET_ID = 'PASTE_SHEET_ID_HERE';   // from the responses sheet URL

var RESULT = ['Completed without help / Berjaya tanpa bantuan',
              'Completed with help / Berjaya dengan bantuan',
              'Not completed / Tidak berjaya'];
var TIME = ['Less than 30 seconds / Kurang 30 saat',
            '30 seconds - 1 minute / 30 saat - 1 minit',
            '1 - 2 minutes / 1 - 2 minit',
            '2 - 3 minutes / 2 - 3 minit',
            '3 - 5 minutes / 3 - 5 minit',
            'More than 5 minutes / Lebih 5 minit'];

function updateUatForm() {
  var form = FormApp.openById(FORM_ID);

  // Remove the old questions and the old response link.
  form.getItems().forEach(function (it) { form.deleteItem(it); });
  try { form.removeDestination(); } catch (e) {}
  form.deleteAllResponses();

  form.setDescription(
    'Thank you for taking part in this test of the Lakoh Sport system. Most questions only need one tap. ' +
    'No personal data is collected; you are identified only by a participant code.\n' +
    'Terima kasih kerana menyertai ujian sistem Lakoh Sport. Kebanyakan soalan hanya perlu ditanda. ' +
    'Tiada data peribadi dikumpul; anda dikenal pasti melalui kod peserta sahaja.'
  );
  form.setCollectEmail(false);
  form.setProgressBar(true);
  form.setConfirmationMessage('Thank you! / Terima kasih!');

  // ---------- Section 1: participant ----------
  form.addTextItem()
    .setTitle('Participant code / Kod peserta')
    .setHelpText('Given by the facilitator, e.g. C1, S1. / Diberi oleh fasilitator.')
    .setRequired(true);

  form.addCheckboxItem()
    .setTitle('Consent / Persetujuan')
    .setChoiceValues(['I agree to take part and for my anonymous answers to be used in the project report. / Saya bersetuju menyertai ujian ini dan jawapan tanpa nama saya digunakan dalam laporan projek.'])
    .setRequired(true);

  var role = form.addMultipleChoiceItem()
    .setTitle('Role in this test / Peranan dalam ujian ini')
    .setRequired(true);

  // ---------- Section 2: customer tasks ----------
  var customerPage = form.addPageBreakItem()
    .setTitle('Customer tasks / Tugasan pelanggan')
    .setHelpText('For each task, choose the result and how long it took. / Bagi setiap tugasan, pilih keputusan dan masa yang diambil.');
  addTasks(form, [
    'Task 1: Register and verify an account / Daftar dan sahkan akaun',
    'Task 2: Find a jersey and add it to the cart / Cari jersi dan masukkan ke troli',
    'Task 3: Check out and pay for the order / Checkout dan bayar pesanan',
    'Task 4: Design a jersey in the 3D designer / Reka jersi dalam 3D designer',
    'Task 5: Book the football field for two hours / Tempah padang bola selama dua jam',
    'Task 6: Check the order and download the invoice / Semak pesanan dan muat turun invois'
  ]);

  // ---------- Section 3: staff tasks ----------
  var staffPage = form.addPageBreakItem()
    .setTitle('Staff tasks / Tugasan staf')
    .setHelpText('For each task, choose the result and how long it took. Tasks 8 and 10 use the ADMIN account. / Bagi setiap tugasan, pilih keputusan dan masa yang diambil.');
  addTasks(form, [
    'Task 7: Add a product with stock / Tambah produk dengan stok',
    'Task 8: Update an order to Shipped / Kemas kini pesanan kepada Shipped',
    'Task 9: Reply to a live chat message / Balas mesej live chat',
    'Task 10: Download the monthly sales report / Muat turun laporan jualan bulanan'
  ], true);

  // ---------- Section 4: SUS ----------
  var susPage = form.addPageBreakItem()
    .setTitle('System Usability Scale (SUS)')
    .setHelpText('Choose one answer for each statement. / Pilih satu jawapan bagi setiap kenyataan.');
  var sus = [
    'I think that I would like to use this system frequently. / Saya rasa saya ingin menggunakan sistem ini dengan kerap.',
    'I found the system unnecessarily complex. / Saya dapati sistem ini rumit tanpa sebab.',
    'I thought the system was easy to use. / Saya rasa sistem ini mudah digunakan.',
    'I think that I would need the support of a technical person to be able to use this system. / Saya rasa saya memerlukan bantuan orang teknikal untuk menggunakan sistem ini.',
    'I found the various functions in this system were well integrated. / Saya dapati pelbagai fungsi dalam sistem ini disepadukan dengan baik.',
    'I thought there was too much inconsistency in this system. / Saya rasa terdapat terlalu banyak ketidakkonsistenan dalam sistem ini.',
    'I would imagine that most people would learn to use this system very quickly. / Saya rasa kebanyakan orang akan belajar menggunakan sistem ini dengan cepat.',
    'I found the system very cumbersome to use. / Saya dapati sistem ini sangat menyusahkan untuk digunakan.',
    'I felt very confident using the system. / Saya berasa sangat yakin menggunakan sistem ini.',
    'I needed to learn a lot of things before I could get going with this system. / Saya perlu belajar banyak perkara sebelum boleh mula menggunakan sistem ini.'
  ];
  var scale = ['1 - Strongly disagree / Sangat tidak setuju',
               '2 - Disagree / Tidak setuju',
               '3 - Neutral / Neutral',
               '4 - Agree / Setuju',
               '5 - Strongly agree / Sangat setuju'];
  sus.forEach(function (s, i) {
    form.addMultipleChoiceItem()
      .setTitle('SUS ' + (i + 1) + '. ' + s)
      .setChoiceValues(scale)
      .setRequired(true);
  });

  // ---------- Section 5: feedback (tick boxes) ----------
  form.addPageBreakItem().setTitle('Feedback / Maklum balas')
    .setHelpText('Tick all that apply. / Tanda semua yang berkenaan.');

  form.addCheckboxItem()
    .setTitle('What did you like about the system? / Apa yang anda suka tentang sistem ini?')
    .setChoiceValues([
      'Easy to browse and find products / Mudah melihat dan mencari produk',
      '3D jersey designer / Reka jersi 3D',
      'Online payment / Pembayaran dalam talian',
      'Football field booking / Tempahan padang bola',
      'Tracking orders and bookings / Menjejak pesanan dan tempahan',
      'Notifications / Notifikasi',
      'Live chat with the store / Live chat dengan kedai',
      'Office dashboard and reports (staff) / Dashboard dan laporan office (staf)'
    ])
    .showOtherOption(true)
    .setRequired(true);

  form.addCheckboxItem()
    .setTitle('What problems did you face? / Apakah masalah yang anda hadapi?')
    .setChoiceValues([
      'No problem / Tiada masalah',
      'Hard to find a menu or function / Sukar mencari menu atau fungsi',
      'Pages loaded slowly / Halaman lambat dimuatkan',
      'Error messages were unclear / Mesej ralat tidak jelas',
      'The 3D designer was hard to use / 3D designer sukar digunakan',
      'Problem with checkout or payment / Masalah semasa checkout atau bayaran',
      'Booking time slots were confusing / Slot masa tempahan mengelirukan',
      'Text or buttons too small on the phone / Teks atau butang terlalu kecil di telefon'
    ])
    .showOtherOption(true)
    .setRequired(true);

  form.addCheckboxItem()
    .setTitle('What should be improved? / Apa yang perlu ditambah baik?')
    .setChoiceValues([
      'Nothing, it is good as it is / Tiada, sudah baik',
      'Simpler navigation / Navigasi lebih mudah',
      'Faster loading / Lebih pantas',
      'More payment methods / Lebih banyak kaedah bayaran',
      'More jersey designs and options / Lebih banyak reka bentuk dan pilihan jersi',
      'Clearer booking schedule / Jadual tempahan lebih jelas',
      'Better layout on the phone / Paparan telefon lebih baik'
    ])
    .showOtherOption(true)
    .setRequired(true);

  form.addScaleItem()
    .setTitle('Overall, how satisfied are you with the system? / Secara keseluruhan, sejauh mana anda berpuas hati dengan sistem ini?')
    .setBounds(1, 5)
    .setLabels('Very dissatisfied / Sangat tidak puas hati', 'Very satisfied / Sangat puas hati')
    .setRequired(true);

  form.addParagraphTextItem()
    .setTitle('Other comments (optional) / Komen lain (pilihan)');

  // ---------- Branching ----------
  role.setChoices([
    role.createChoice('Customer / Pelanggan', customerPage),
    role.createChoice('Staff - sales admin', staffPage),
    role.createChoice('Staff - sales administrator', staffPage)
  ]);
  staffPage.setGoToPage(susPage);

  // New response tab in the same spreadsheet.
  form.setDestination(FormApp.DestinationType.SPREADSHEET, SHEET_ID);

  Logger.log('Updated. Share link: ' + form.getPublishedUrl());
}

function addTasks(form, tasks, staff) {
  tasks.forEach(function (t) {
    form.addSectionHeaderItem().setTitle(t);
    var res = RESULT.slice();
    if (staff) res.push('Not attempted (not my role) / Tidak dibuat (bukan peranan saya)');
    form.addMultipleChoiceItem()
      .setTitle(t + ' - result / keputusan')
      .setChoiceValues(res)
      .setRequired(true);
    var tm = TIME.slice();
    if (staff) tm.push('Not attempted / Tidak dibuat');
    form.addMultipleChoiceItem()
      .setTitle(t + ' - time taken / masa diambil')
      .setChoiceValues(tm)
      .setRequired(true);
  });
}
