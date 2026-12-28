// Servis EMAIL: hantar email menggunakan nodemailer dan tetapan SMTP dalam .env.

import nodemailer from "nodemailer";

const smtpHost = process.env.SMTP_HOST;
const smtpPort = Number(process.env.SMTP_PORT ?? 587);
const smtpUser = process.env.SMTP_USER;
const smtpPassword = process.env.SMTP_PASSWORD;

/**
 * transporter: sambungan ke pelayan email (SMTP) melalui nodemailer, dibina daripada tetapan .env.
 * Jika tetapan tiada, ia null dan email dilangkau (berguna semasa pembangunan tempatan).
 * Port 465 menggunakan sambungan selamat terus (secure); port lain (587) menaik taraf ke TLS.
 * Had masa pendek supaya pelanggan tidak menunggu lama jika pelayan email bermasalah.
 */
const transporter =
  smtpHost && smtpUser && smtpPassword
    ? nodemailer.createTransport({
        host: smtpHost,
        port: smtpPort,
        secure: smtpPort === 465,
        // Customers wait for some emails (sign-up code): give up early if the mail server is stuck.
        connectionTimeout: 10_000,
        greetingTimeout: 10_000,
        socketTimeout: 20_000,
        auth: {
          user: smtpUser,
          pass: smtpPassword,
        },
      })
    : null;

// Hantar satu email (penerima, tajuk, kandungan HTML).
/**
 * FUNGSI: sendEmail
 * APA: Hantar satu email (penerima, tajuk, teks biasa, dan HTML pilihan).
 * OUTPUT: true jika berjaya, false jika SMTP tidak ditetapkan atau penghantaran gagal. Tidak membaling ralat,
 *   jadi pemanggil boleh memutuskan apa perlu dibuat (contoh tunjuk mesej "cuba lagi").
 */
export async function sendEmail(params: {
  to: string;
  subject: string;
  text: string;
  html?: string;
}): Promise<boolean> {
  if (!transporter) {
    console.warn("Email skipped: SMTP configuration is missing.");
    return false;
  }

  try {
    const info = await transporter.sendMail({
      from: process.env.SMTP_FROM || smtpUser,
      to: params.to,
      subject: params.subject,
      text: params.text,
      html: params.html,
    });

    console.log(`Email sent: "${params.subject}" -> ${info.accepted.join(", ")} (${info.response})`);
    return true;
  } catch (error) {
    console.error("Email delivery failed:", error);
    return false;
  }
}
