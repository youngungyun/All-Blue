ALTER TABLE collections
	DROP CONSTRAINT collections_species_check;

ALTER TABLE collections
	ADD CONSTRAINT check_collections_species
		CHECK (species IN ('STARFISH', 'SEA_URCHIN'));
