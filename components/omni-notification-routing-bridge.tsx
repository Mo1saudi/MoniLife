import { useEffect } from "react";
import { Platform } from "react-native";

import { getPresentedOmniCampaignNotifications, handleLastOmniNotificationResponse, observeOmniCampaignNotifications, observeOmniNotificationActions, observeOmniNotificationResponses } from "@/lib/omni-notifications";
import type { OmniNotificationAction } from "@/lib/notification-actions";
import type { CampaignCard, CampaignLinkClick, OmniNotificationTarget } from "@/lib/notification-routing";

export function OmniNotificationRoutingBridge({ onTarget, onAction, onCampaignLinkClick, onCampaignCard, onCampaignSection, onCampaignScreen }: { onTarget: (target: OmniNotificationTarget) => void; onAction?: (action: OmniNotificationAction) => void; onCampaignLinkClick?: (click: CampaignLinkClick) => void; onCampaignCard?: (card: CampaignCard) => void; onCampaignSection?: (section: CampaignCard["section"]) => void; onCampaignScreen?: (screen: string) => void }) {
  useEffect(() => {
    if (Platform.OS === "web") return;
    void handleLastOmniNotificationResponse(onTarget, onCampaignLinkClick, onCampaignCard, onCampaignSection, onCampaignScreen);
    if (onCampaignCard) {
      void getPresentedOmniCampaignNotifications().then((cards) => cards.forEach(onCampaignCard)).catch(() => undefined);
    }
    const responseSubscription = observeOmniNotificationResponses(onTarget, onCampaignLinkClick, onCampaignCard, onCampaignSection, onCampaignScreen);
    const actionSubscription = onAction ? observeOmniNotificationActions(onAction) : () => undefined;
    const receiptSubscription = onCampaignCard ? observeOmniCampaignNotifications(onCampaignCard) : () => undefined;
    return () => {
      responseSubscription();
      actionSubscription();
      receiptSubscription();
    };
  }, [onAction, onCampaignCard, onCampaignLinkClick, onCampaignScreen, onCampaignSection, onTarget]);

  return null;
}
