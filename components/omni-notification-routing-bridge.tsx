import { useEffect } from "react";
import { Platform } from "react-native";

import { getPresentedOmniCampaignNotifications, handleLastOmniNotificationResponse, observeOmniCampaignNotifications, observeOmniNotificationResponses } from "@/lib/omni-notifications";
import type { CampaignCard, CampaignLinkClick, OmniNotificationTarget } from "@/lib/notification-routing";

export function OmniNotificationRoutingBridge({ onTarget, onCampaignLinkClick, onCampaignCard, onCampaignSection }: { onTarget: (target: OmniNotificationTarget) => void; onCampaignLinkClick?: (click: CampaignLinkClick) => void; onCampaignCard?: (card: CampaignCard) => void; onCampaignSection?: (section: CampaignCard["section"]) => void }) {
  useEffect(() => {
    if (Platform.OS === "web") return;
    void handleLastOmniNotificationResponse(onTarget, onCampaignLinkClick, onCampaignCard, onCampaignSection);
    if (onCampaignCard) {
      void getPresentedOmniCampaignNotifications().then((cards) => cards.forEach(onCampaignCard)).catch(() => undefined);
    }
    const responseSubscription = observeOmniNotificationResponses(onTarget, onCampaignLinkClick, onCampaignCard, onCampaignSection);
    const receiptSubscription = onCampaignCard ? observeOmniCampaignNotifications(onCampaignCard) : () => undefined;
    return () => {
      responseSubscription();
      receiptSubscription();
    };
  }, [onCampaignCard, onCampaignLinkClick, onCampaignSection, onTarget]);

  return null;
}
