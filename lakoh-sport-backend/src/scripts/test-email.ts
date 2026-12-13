// Skrip ujian: hantar satu email percubaan untuk memastikan tetapan SMTP (.env) berfungsi.
// Jalankan secara manual; tidak digunakan oleh sistem.
import "dotenv/config";
import nodemailer from "nodemailer";

// Baca tetapan SMTP, cipta transporter nodemailer dan hantar email ujian.
async function main() {
  const user = process.env.SMTP_USER;
  const password = process.env.SMTP_PASSWORD;

  if (!user || !password) {
    throw new Error("SMTP_USER or SMTP_PASSWORD is missing.");
  }

  const transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST ?? "smtp.gmail.com",
    port: Number(process.env.SMTP_PORT ?? 587),
    secure: Number(process.env.SMTP_PORT ?? 587) === 465,
    auth: {
      user,
      pass: password,
    },
  });

  await transporter.verify();
  console.log("Gmail SMTP connection verified.");

  const result = await transporter.sendMail({
    from: process.env.SMTP_FROM ?? user,
    to: user,
    subject: "Lakoh Sport — SMTP Test",
    text: "Your Lakoh Sport email service is configured successfully.",
  });

  console.log("Test email accepted by SMTP server:", result.messageId);
}

main().catch((error) => {
  console.error("SMTP test failed:", error);
  process.exitCode = 1;
});