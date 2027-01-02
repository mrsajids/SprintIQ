import "dotenv/config";
import nodemailer from "nodemailer";

export interface Email {
    to: string;
    subject: string;
    text: string;
    html: string;
}

const { SMTP_HOST, SMTP_USER, SMTP_PASS, EMAIL_FROM } = process.env;
const SMTP_PORT = Number(process.env.SMTP_PORT) || 587;

const transport = SMTP_HOST
    ? nodemailer.createTransport({
          host: SMTP_HOST,
          port: SMTP_PORT,
          secure: SMTP_PORT === 465,
          auth: SMTP_USER ? { user: SMTP_USER, pass: SMTP_PASS } : undefined,
          connectionTimeout: 10_000,
          greetingTimeout: 10_000,
          socketTimeout: 15_000,
      })
    : null;

const isProduction = process.env.NODE_ENV === "production";

/** False only in production without SMTP settings. In development, emails are printed to the log. */
export const canSendEmail = () => transport !== null || !isProduction;

/** Connects and signs in to the email server without sending anything. Throws if that fails. */
export async function checkEmailServer(): Promise<void> {
    await transport?.verify();
}

export async function sendEmail({ to, ...content }: Email): Promise<void> {
    if (transport) {
        await transport.sendMail({
            from: EMAIL_FROM || SMTP_USER,
            // As an object, so the address is never parsed as a list of recipients.
            to: { name: "", address: to },
            ...content,
        });
        return;
    }
    if (isProduction) throw new Error("SMTP_HOST is not set");
    console.log(`\n[email] SMTP_HOST is not set, so this was not sent\nTo: ${to}\nSubject: ${content.subject}\n\n${content.text}\n`);
}
