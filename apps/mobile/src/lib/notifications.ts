import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import type { ExpenseDTO } from './api';
import { formatBRL } from './format';

const ALERTS_ENABLED_KEY = '@hestia/bill_alerts_enabled';
const CHANNEL_ID = 'hestia-bill-reminders';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

export async function getBillAlertsEnabled(): Promise<boolean> {
  try {
    const raw = await AsyncStorage.getItem(ALERTS_ENABLED_KEY);
    return raw === 'true';
  } catch {
    return false;
  }
}

export async function setBillAlertsEnabled(enabled: boolean): Promise<boolean> {
  if (Platform.OS === 'web') {
    await AsyncStorage.setItem(ALERTS_ENABLED_KEY, 'false');
    return false;
  }

  if (enabled) {
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
        name: 'Vencimento de Contas',
        importance: Notifications.AndroidImportance.DEFAULT,
      });
    }
    const { status: existing } = await Notifications.getPermissionsAsync();
    let finalStatus = existing;
    if (existing !== 'granted') {
      const { status } = await Notifications.requestPermissionsAsync();
      finalStatus = status;
    }
    if (finalStatus !== 'granted') {
      await AsyncStorage.setItem(ALERTS_ENABLED_KEY, 'false');
      return false;
    }
  } else {
    await Notifications.cancelAllScheduledNotificationsAsync();
  }

  await AsyncStorage.setItem(ALERTS_ENABLED_KEY, enabled ? 'true' : 'false');
  return enabled;
}

/**
 * Schedules local reminders (2 days before and on the due date at 09:00)
 * for all unpaid expenses with future due dates.
 */
export async function syncBillDueNotifications(expenses: ExpenseDTO[]): Promise<number> {
  if (Platform.OS === 'web') return 0;

  const enabled = await getBillAlertsEnabled();
  if (!enabled) return 0;

  try {
    await Notifications.cancelAllScheduledNotificationsAsync();

    const now = Date.now();
    let scheduledCount = 0;

    for (const exp of expenses) {
      if (exp.status === 'PAID') continue;

      const due = new Date(exp.dueDate);
      const year = due.getUTCFullYear();
      const month = due.getUTCMonth();
      const day = due.getUTCDate();

      const amountLabel = exp.amount ? ` (${formatBRL(exp.amount)})` : ' (informar valor)';

      // Reminder 2 days before at 09:00 local time
      const twoDaysBefore = new Date(year, month, day - 2, 9, 0, 0);
      if (twoDaysBefore.getTime() > now + 60_000) {
        await Notifications.scheduleNotificationAsync({
          content: {
            title: 'Conta vencendo em 2 dias',
            body: `${exp.title}${amountLabel} vence em breve.`,
            data: { expenseId: exp.id },
          },
          trigger: {
            type: Notifications.SchedulableTriggerInputTypes.DATE,
            date: twoDaysBefore,
            channelId: Platform.OS === 'android' ? CHANNEL_ID : undefined,
          },
        });
        scheduledCount += 1;
      }

      // Reminder on due day at 09:00 local time
      const onDueDay = new Date(year, month, day, 9, 0, 0);
      if (onDueDay.getTime() > now + 60_000) {
        await Notifications.scheduleNotificationAsync({
          content: {
            title: 'Conta vence hoje',
            body: `${exp.title}${amountLabel} vence hoje.`,
            data: { expenseId: exp.id },
          },
          trigger: {
            type: Notifications.SchedulableTriggerInputTypes.DATE,
            date: onDueDay,
            channelId: Platform.OS === 'android' ? CHANNEL_ID : undefined,
          },
        });
        scheduledCount += 1;
      }
    }

    return scheduledCount;
  } catch {
    return 0;
  }
}
