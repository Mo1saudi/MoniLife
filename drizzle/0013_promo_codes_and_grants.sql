CREATE TABLE IF NOT EXISTS `promo_codes` (
	`id` int AUTO_INCREMENT NOT NULL,
	`code` varchar(24) NOT NULL,
	`discountType` enum('percent','fixed') NOT NULL,
	`discountValue` int NOT NULL,
	`maxUses` int,
	`expiresAt` timestamp NULL,
	`active` boolean NOT NULL DEFAULT true,
	`createdByUserId` int,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `promo_codes_id` PRIMARY KEY(`id`),
	CONSTRAINT `promo_codes_code_unique` UNIQUE(`code`)
);--> statement-breakpoint
CREATE INDEX `promo_codes_active_idx` ON `promo_codes` (`active`,`expiresAt`);--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `promo_redemptions` (
	`id` int AUTO_INCREMENT NOT NULL,
	`promoCodeId` int NOT NULL,
	`email` varchar(320) NOT NULL,
	`subscriptionRequestId` int,
	`discountEgp` int NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `promo_redemptions_id` PRIMARY KEY(`id`)
);--> statement-breakpoint
CREATE INDEX `promo_redemptions_code_idx` ON `promo_redemptions` (`promoCodeId`,`createdAt`);--> statement-breakpoint
CREATE INDEX `promo_redemptions_email_idx` ON `promo_redemptions` (`email`);--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `subscription_grants` (
	`id` int AUTO_INCREMENT NOT NULL,
	`email` varchar(320) NOT NULL,
	`tier` enum('pro','elite') NOT NULL,
	`durationDays` int,
	`expiresAt` timestamp NULL,
	`reason` varchar(300),
	`grantedByUserId` int,
	`revokedAt` timestamp NULL,
	`revokedByUserId` int,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `subscription_grants_id` PRIMARY KEY(`id`)
);--> statement-breakpoint
CREATE INDEX `subscription_grants_email_idx` ON `subscription_grants` (`email`,`revokedAt`,`expiresAt`);
