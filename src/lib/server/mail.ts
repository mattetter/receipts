// Sends email through Resend (https://resend.com). Without RESEND_API_KEY, which is normal in
// development, the email is printed to the terminal instead, so links can be clicked from there.
import { dev } from '$app/env';
import { EMAIL_FROM, RESEND_API_KEY } from '$app/env/private';

export async function sendMail(msg: { to: string; subject: string; text: string }) {
	if (!RESEND_API_KEY) {
		if (!dev) console.error('RESEND_API_KEY is not set: email was NOT sent to', msg.to);
		console.log(`\n----- Email (printed, not sent) -----\nTo: ${msg.to}\nSubject: ${msg.subject}\n\n${msg.text}\n-------------------------------------\n`);
		return;
	}
	const res = await fetch('https://api.resend.com/emails', {
		method: 'POST',
		headers: { Authorization: `Bearer ${RESEND_API_KEY}`, 'Content-Type': 'application/json' },
		body: JSON.stringify({ from: EMAIL_FROM, to: msg.to, subject: msg.subject, text: msg.text })
	});
	if (!res.ok) throw new Error(`Resend refused the email (${res.status}): ${await res.text()}`);
}
