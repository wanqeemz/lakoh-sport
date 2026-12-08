/**
 * Lakoh Sport - UAT form, version 3 (plain-sentence questions, no header boxes).
 * Rebuilds the EXISTING form (same links). The form description is kept as it is.
 * Paste into Apps Script (replace all), then Run > updateUatForm.
 * WARNING: deletes all existing responses in the form.
 */
var FORM_ID = 'PASTE_FORM_ID_HERE';
var SHEET_ID = 'PASTE_SHEET_ID_HERE';

var RESULT = ['Ya, tanpa bantuan / Yes, without help',
              'Ya, dengan bantuan / Yes, with help',
              'Tidak berjaya / No, I could not complete it'];
var TIME = ['Kurang 30 saat / Less than 30 seconds',
            '30 saat - 1 minit / 30 seconds - 1 minute',
            '1 - 2 minit / 1 - 2 minutes',
            '2 - 3 minit / 2 - 3 minutes',
            '3 - 5 minit / 3 - 5 minutes',
            'Lebih 5 minit / More than 5 minutes'];
var NA = 'Tidak berkenaan (bukan peranan saya) / Not applicable (not my role)';

// [Malay action, English action]
var CUSTOMER_TASKS = [
  ['mendaftar dan mengesahkan akaun', 'register and verify an account'],
  ['mencari jersi dan memasukkannya ke dalam troli', 'find a jersey and add it to the cart'],
  ['membuat checkout dan membayar pesanan', 'check out and pay for the order'],
  ['mereka jersi dalam 3D designer', 'design a jersey in the 3D designer'],
  ['menempah padang bola selama dua jam', 'book the football field for two hours'],
  ['menyemak pesanan dan memuat turun invois', 'check the order and download the invoice']
];
var STAFF_TASKS = [
  ['menambah produk berserta stok', 'add a product with stock'],
  ['mengemas kini status pesanan kepada Shipped', 'update an order to Shipped'],
  ['membalas mesej live chat', 'reply to a live chat message'],
  ['memuat turun laporan jualan bulanan', 'download the monthly sales report']
];

function updateUatForm() {
  var form = FormApp.openById(FORM_ID);

  form.getItems().forEach(function (it) { form.deleteItem(it); });
  try { form.removeDestination(); } catch (e) {}
  form.deleteAllResponses();

  form.setCollectEmail(false);
  form.setProgressBar(true);
  form.setConfirmationMessage('Terima kasih atas penyertaan anda. / Thank you for taking part.');

  // ---------- Section 1: participant ----------
  form.addCheckboxItem()
    .setTitle('Adakah anda bersetuju untuk menyertai ujian ini? / Do you agree to take part in this test?')
    .setChoiceValues(['Ya, saya bersetuju menyertai ujian ini dan jawapan saya (tanpa nama) digunakan dalam laporan projek. / Yes, I agree to take part and for my anonymous answers to be used in the project report.'])
    .setRequired(true);

  var role = form.addMultipleChoiceItem()
    .setTitle('Apakah peranan anda dalam ujian ini? / What is your role in this test?')
    .setRequired(true);

  // ---------- Section 2: customer tasks ----------
  var customerPage = form.addPageBreakItem()
    .setTitle('Tugasan pelanggan / Customer tasks')
    .setHelpText('Jawab dua soalan bagi setiap tugasan yang anda lakukan. / Answer two questions for each task you did.');
  addTasks(form, CUSTOMER_TASKS, 1, false);

  // ---------- Section 3: staff tasks ----------
  var staffPage = form.addPageBreakItem()
    .setTitle('Tugasan staf / Staff tasks')
    .setHelpText('Jawab dua soalan bagi setiap tugasan. Jika tugasan itu bukan peranan anda, pilih "Tidak berkenaan". / ' +
                 'Answer two questions for each task. If the task is not part of your role, choose "Not applicable".');
  addTasks(form, STAFF_TASKS, 7, true);

  // ---------- Section 4: SUS ----------
  var susPage = form.addPageBreakItem()
    .setTitle('Penilaian kebolehgunaan sistem / System usability')
    .setHelpText('Sejauh mana anda bersetuju dengan setiap kenyataan di bawah? / How much do you agree with each statement below?');
  var sus = [
    'Saya rasa saya ingin menggunakan sistem ini dengan kerap. / I think that I would like to use this system frequently.',
    'Saya dapati sistem ini rumit tanpa sebab. / I found the system unnecessarily complex.',
    'Saya rasa sistem ini mudah digunakan. / I thought the system was easy to use.',
    'Saya rasa saya memerlukan bantuan orang teknikal untuk menggunakan sistem ini. / I think that I would need the support of a technical person to be able to use this system.',
    'Saya dapati pelbagai fungsi dalam sistem ini disepadukan dengan baik. / I found the various functions in this system were well integrated.',
    'Saya rasa terdapat terlalu banyak ketidakkonsistenan dalam sistem ini. / I thought there was too much inconsistency in this system.',
    'Saya rasa kebanyakan orang akan dapat belajar menggunakan sistem ini dengan cepat. / I would imagine that most people would learn to use this system very quickly.',
    'Saya dapati sistem ini sangat menyusahkan untuk digunakan. / I found the system very cumbersome to use.',
    'Saya berasa sangat yakin semasa menggunakan sistem ini. / I felt very confident using the system.',
    'Saya perlu mempelajari banyak perkara sebelum boleh mula menggunakan sistem ini. / I needed to learn a lot of things before I could get going with this system.'
  ];
  var scale = ['1 - Sangat tidak setuju / Strongly disagree',
               '2 - Tidak setuju / Disagree',
               '3 - Neutral / Neutral',
               '4 - Setuju / Agree',
               '5 - Sangat setuju / Strongly agree'];
  sus.forEach(function (s, i) {
    form.addMultipleChoiceItem()
      .setTitle((i + 1) + '. ' + s)
      .setChoiceValues(scale)
      .setRequired(true);
  });

  // ---------- Section 5: feedback ----------
  form.addPageBreakItem().setTitle('Maklum balas / Feedback')
    .setHelpText('Anda boleh memilih lebih daripada satu jawapan. / You may choose more than one answer.');

  form.addCheckboxItem()
    .setTitle('Apakah yang anda suka tentang sistem ini? / What did you like about the system?')
    .setChoiceValues([
      'Mudah melihat dan mencari produk / Easy to browse and find products',
      'Reka jersi 3D / 3D jersey designer',
      'Pembayaran dalam talian / Online payment',
      'Tempahan padang bola / Football field booking',
      'Menjejak pesanan dan tempahan / Tracking orders and bookings',
      'Notifikasi / Notifications',
      'Live chat dengan kedai / Live chat with the store',
      'Dashboard dan laporan office (staf) / Office dashboard and reports (staff)'
    ])
    .showOtherOption(true)
    .setRequired(true);

  form.addCheckboxItem()
    .setTitle('Apakah masalah yang anda hadapi semasa menggunakan sistem ini? / What problems did you face while using the system?')
    .setChoiceValues([
      'Tiada masalah / No problem',
      'Sukar mencari menu atau fungsi / Hard to find a menu or function',
      'Halaman lambat dimuatkan / Pages loaded slowly',
      'Mesej ralat tidak jelas / Error messages were unclear',
      '3D designer sukar digunakan / The 3D designer was hard to use',
      'Masalah semasa checkout atau bayaran / Problem with checkout or payment',
      'Slot masa tempahan mengelirukan / Booking time slots were confusing',
      'Teks atau butang terlalu kecil di telefon / Text or buttons too small on the phone'
    ])
    .showOtherOption(true)
    .setRequired(true);

  form.addCheckboxItem()
    .setTitle('Apakah yang perlu ditambah baik dalam sistem ini? / What should be improved in the system?')
    .setChoiceValues([
      'Tiada, sudah baik / Nothing, it is good as it is',
      'Navigasi lebih mudah / Simpler navigation',
      'Lebih pantas / Faster loading',
      'Lebih banyak kaedah bayaran / More payment methods',
      'Lebih banyak reka bentuk dan pilihan jersi / More jersey designs and options',
      'Jadual tempahan lebih jelas / Clearer booking schedule',
      'Paparan telefon lebih baik / Better layout on the phone'
    ])
    .showOtherOption(true)
    .setRequired(true);

  form.addScaleItem()
    .setTitle('Secara keseluruhan, sejauh mana anda berpuas hati dengan sistem ini? / Overall, how satisfied are you with the system?')
    .setBounds(1, 5)
    .setLabels('Sangat tidak puas hati / Very dissatisfied', 'Sangat puas hati / Very satisfied')
    .setRequired(true);

  form.addParagraphTextItem()
    .setTitle('Adakah anda mempunyai komen lain? (pilihan) / Do you have any other comments? (optional)');

  // ---------- Branching ----------
  role.setChoices([
    role.createChoice('Pelanggan / Customer', customerPage),
    role.createChoice('Staf - sales admin / Staff - sales admin', staffPage),
    role.createChoice('Staf - sales administrator / Staff - sales administrator', staffPage)
  ]);
  // After the customer page, skip the staff page and go to the SUS page.
  staffPage.setGoToPage(susPage);

  form.setDestination(FormApp.DestinationType.SPREADSHEET, SHEET_ID);
  Logger.log('Updated. Share link: ' + form.getPublishedUrl());
}

function addTasks(form, tasks, startNo, staff) {
  tasks.forEach(function (t, i) {
    var n = startNo + i;
    var res = RESULT.slice();
    var tm = TIME.slice();
    if (staff) { res.push(NA); tm.push(NA); }
    form.addMultipleChoiceItem()
      .setTitle(n + 'a. Adakah anda berjaya ' + t[0] + '? / Did you manage to ' + t[1] + '?')
      .setChoiceValues(res)
      .setRequired(true);
    form.addMultipleChoiceItem()
      .setTitle(n + 'b. Berapa lama masa yang anda ambil untuk ' + t[0] + '? / How long did it take you to ' + t[1] + '?')
      .setChoiceValues(tm)
      .setRequired(true);
  });
}
