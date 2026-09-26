import { env } from '../../config/env';
import { prisma } from '../../models/prisma';
import { WhatsAppTemplateType } from '@prisma/client';

export type WhatsAppSendInput = {
  mobile: string;
  userId?: string;
  messageType: WhatsAppTemplateType;
  templateName?: string;
  payload: Record<string, unknown>;
};

/**
 * AiSensy / WhatsApp Business API integration.
 * Falls back to queued DB record when provider is disabled.
 */
export async function sendWhatsAppMessage(input: WhatsAppSendInput) {
  const template = await prisma.whatsAppTemplate.findFirst({
    where: {
      templateType: input.messageType,
      status: 'ACTIVE',
      ...(input.templateName ? { name: input.templateName } : {}),
    },
  });

  const message = await prisma.whatsAppMessage.create({
    data: {
      userId: input.userId,
      mobile: input.mobile,
      templateId: template?.id,
      messageType: input.messageType,
      payload: input.payload as object,
      status: 'QUEUED',
    },
  });

  if (!env.whatsapp.enabled || !env.whatsapp.apiKey || !env.whatsapp.campaignUrl) {
    return { message, sent: false, reason: 'WHATSAPP_DISABLED' as const };
  }

  try {
    const response = await fetch(env.whatsapp.campaignUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${env.whatsapp.apiKey}`,
      },
      body: JSON.stringify({
        campaignName: template?.templateName ?? input.messageType,
        destination: input.mobile,
        userName: String(input.payload.name ?? 'Customer'),
        templateParams: Object.values(input.payload).map(String),
        source: 'REDEEM',
        media: {},
        buttons: [],
        carouselCards: [],
        location: {},
        attributes: input.payload,
      }),
    });

    const body = (await response.json().catch(() => ({}))) as {
      submitted_message_id?: string;
      messageId?: string;
      error?: string;
    };

    if (!response.ok) {
      await prisma.whatsAppMessage.update({
        where: { id: message.id },
        data: {
          status: 'FAILED',
          failedAt: new Date(),
          errorMessage: body.error ?? `HTTP ${response.status}`,
        },
      });
      return { message, sent: false, reason: 'PROVIDER_ERROR' as const };
    }

    const updated = await prisma.whatsAppMessage.update({
      where: { id: message.id },
      data: {
        status: 'SENT',
        sentAt: new Date(),
        providerMessageId: body.submitted_message_id ?? body.messageId ?? null,
      },
    });

    return { message: updated, sent: true };
  } catch (err) {
    await prisma.whatsAppMessage.update({
      where: { id: message.id },
      data: {
        status: 'FAILED',
        failedAt: new Date(),
        errorMessage: err instanceof Error ? err.message : 'Unknown error',
      },
    });
    return { message, sent: false, reason: 'PROVIDER_ERROR' as const };
  }
}

/**
 * Click-to-Chat fallback (wa.me). Not an API send — customer must press Send.
 */
export function buildClickToChatUrl(params: {
  name: string;
  mobile: string;
  status: string;
  verifiedAt: string;
}) {
  const number = env.whatsapp.businessNumber.replace(/\D/g, '');
  const text = [
    'NEW USER VERIFIED — REDEEM',
    `Name: ${params.name}`,
    `Mobile: ${params.mobile}`,
    `Status: ${params.status}`,
    `Time: ${params.verifiedAt}`,
    '',
    'A new customer has successfully verified their mobile number on REDEEM.',
  ].join('\n');

  return `https://wa.me/${number}?text=${encodeURIComponent(text)}`;
}
