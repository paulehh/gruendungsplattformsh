import nodemailer from 'nodemailer'
import type { Transporter } from 'nodemailer'
import { useEnv } from '../env'

let transporter: Transporter | undefined

export interface MailMessage {
  to: string
  subject: string
  text: string
}

/**
 * Sends a plain-text e-mail via SMTP. Without SMTP_HOST the message is only
 * logged, so local development never fails because of mail.
 */
export async function sendMail(message: MailMessage): Promise<void> {
  const env = useEnv()
  if (!env.SMTP_HOST) {
    // Never log the recipient: e-mail addresses are personal data.
    logger.info('mail.skipped', { subject: message.subject })
    return
  }
  transporter ??= nodemailer.createTransport({
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    secure: env.SMTP_PORT === 465,
    auth: env.SMTP_USER ? { user: env.SMTP_USER, pass: env.SMTP_PASSWORD } : undefined,
  })
  await transporter.sendMail({ from: env.SMTP_FROM, ...message })
  logger.info('mail.sent', { subject: message.subject })
}
