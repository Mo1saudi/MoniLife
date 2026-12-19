-- مسودة migration للمشاركة (مصروف مشترك / مهمة مشتركة).
-- create table + create index فقط. مفيش أي ALTER أو DROP على أي جدول موجود.
-- مش متطبقة على أي قاعدة بيانات: دي للمراجعة قبل التنفيذ.

CREATE TABLE `share_invites` (
	`id` varchar(64) NOT NULL,
	`code` varchar(16) NOT NULL,
	`ownerEmail` varchar(320) NOT NULL,
	`kind` enum('expense','task') NOT NULL,
	`payloadJson` longtext NOT NULL,
	`targetKind` enum('email','phone') NOT NULL,
	`targetValue` varchar(320) NOT NULL,
	`status` enum('pending','accepted','declined','revoked') NOT NULL DEFAULT 'pending',
	`acceptedByEmail` varchar(320),
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`respondedAt` timestamp,
	CONSTRAINT `share_invites_id` PRIMARY KEY(`id`),
	CONSTRAINT `share_invites_code_unique` UNIQUE(`code`)
);

CREATE TABLE `share_participants` (
	`id` int AUTO_INCREMENT NOT NULL,
	`shareId` varchar(64) NOT NULL,
	`email` varchar(320) NOT NULL,
	`shareAmount` varchar(24),
	`settled` boolean NOT NULL DEFAULT false,
	`joinedAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `share_participants_id` PRIMARY KEY(`id`)
);

CREATE INDEX `share_invites_owner_idx` ON `share_invites` (`ownerEmail`,`createdAt`);
CREATE INDEX `share_invites_target_idx` ON `share_invites` (`targetValue`,`status`);
CREATE INDEX `share_participants_share_idx` ON `share_participants` (`shareId`);
CREATE INDEX `share_participants_email_idx` ON `share_participants` (`email`);
