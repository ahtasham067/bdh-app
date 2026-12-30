// The online ways to pay offered now: only while the app's switch (`flags.onlinePayments` of
// GET /api/app/config, never saved on the phone, so off until the server says so) and the shop's
// (`onlinePayments.enabled` of GET /api/settings) both say so, and only those the shop lists.
import { useSettings } from '@/api/queries';
import { ONLINE_METHODS } from '@/lib/payments';
import { useAppConfig } from '@/update/appConfig';

export function useOnlineMethods(): (typeof ONLINE_METHODS)[number][] {
  const flag = useAppConfig()?.flags?.onlinePayments === true;
  const shop = useSettings().data?.onlinePayments;
  if (!flag || shop?.enabled !== true || !Array.isArray(shop.methods)) return [];
  return ONLINE_METHODS.filter((entry) => shop.methods!.includes(entry.value));
}
