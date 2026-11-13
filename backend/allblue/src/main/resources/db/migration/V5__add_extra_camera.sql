ALTER TABLE collections
	RENAME COLUMN image_key
		TO front_image_key;

ALTER TABLE collections
	ADD COLUMN bottom_image_key
		VARCHAR(255);
