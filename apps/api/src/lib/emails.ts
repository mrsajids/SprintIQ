import { APP_URL } from "./config.js";
import type { Email } from "./mailer.js";

// Anyone can type any address into the sign-up form, so these never include text they chose (such as a name).

interface Content {
    subject: string;
    intro: string;
    button: string;
    url: string;
    note: string;
}

function build(to: string, { subject, intro, button, url, note }: Content): Email {
    return {
        to,
        subject,
        text: `${intro}\n\n${button}: ${url}\n\n${note}\n\nSprintIQ`,
        html: `<!doctype html>
<html><body style="margin:0;padding:32px 16px;background:#f4f4f7;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;color:#1f2430">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;background:#ffffff;border:1px solid #e4e5ec;border-radius:12px"><tr><td style="padding:32px">
<p style="margin:0 0 24px;font-size:18px;font-weight:700">SprintIQ</p>
<h1 style="margin:0 0 12px;font-size:20px">${subject}</h1>
<p style="margin:0 0 24px;font-size:15px;line-height:1.5">${intro}</p>
<p style="margin:0 0 24px"><a href="${url}" style="display:inline-block;padding:12px 20px;background:#4f46e5;color:#ffffff;text-decoration:none;border-radius:8px;font-size:15px;font-weight:600">${button}</a></p>
<p style="margin:0 0 16px;font-size:13px;line-height:1.5;color:#667085">Or paste this link into your browser:<br><a href="${url}" style="color:#4f46e5;word-break:break-all">${url}</a></p>
<p style="margin:0;font-size:13px;line-height:1.5;color:#667085">${note}</p>
</td></tr></table>
</td></tr></table>
</body></html>`,
    };
}

// Tokens go after `#`, which browsers don't send to servers, so they stay out of access logs.
export const confirmEmail = (to: string, token: string) =>
    build(to, {
        subject: "Confirm your email",
        intro: "Confirm this address to finish creating your SprintIQ account.",
        button: "Confirm email",
        url: `${APP_URL}/verify-email#token=${token}`,
        note: "The link works for 24 hours. If you didn't sign up for SprintIQ, ignore this email and no account will be created.",
    });

export const alreadyRegisteredEmail = (to: string) =>
    build(to, {
        subject: "You already have a SprintIQ account",
        intro: "Someone tried to sign up with this address, but it already has an account. Sign in instead. If you don't know your password, choose \"Forgot password?\" on that page.",
        button: "Sign in",
        url: `${APP_URL}/login`,
        note: "If this wasn't you, ignore this email. Nothing about your account has changed.",
    });

export const resetPasswordEmail = (to: string, token: string) =>
    build(to, {
        subject: "Reset your password",
        intro: "We received a request to reset the password for your SprintIQ account.",
        button: "Choose a new password",
        url: `${APP_URL}/reset-password#token=${token}`,
        note: "The link works once, for 1 hour. If you didn't ask for it, ignore this email and your password stays the same.",
    });
