ALTER TABLE `notification_campaigns` ADD `section` enum('tasks','habits','relationships','other') DEFAULT 'other' NOT NULL;
--> statement-breakpoint
ALTER TABLE `notification_devices` ADD `mutedSections` varchar(120) DEFAULT '' NOT NULL;
