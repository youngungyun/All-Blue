package com.ssafy.allblue.collection.entity;

import java.time.Instant;
import java.util.Objects;
import java.util.UUID;

import com.ssafy.allblue.common.domain.Species;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.SequenceGenerator;
import jakarta.persistence.Table;
import lombok.AccessLevel;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;

@Entity
@Table(name = "collections")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class Collection {

	@Id
	@GeneratedValue(strategy = GenerationType.SEQUENCE,
		generator = "collections_generator")
	@SequenceGenerator(
		name = "collections_generator",
		sequenceName = "collections_id_seq",
		allocationSize = 1
	)
	private Long id;

	@Column(name = "event_id", nullable = false, unique = true)
	private UUID eventId;

	@Column(name = "collected_at", nullable = false)
	private Instant collectedAt;

	@Column(name = "received_at", nullable = false)
	private Instant receivedAt;

	@Column(nullable = false)
	@Enumerated(EnumType.STRING)
	private Species species;

	@Column(name = "depth_m")
	private Float depthM;

	@Column(name = "front_image_key")
	private String frontImageKey;

	@Column(name = "bottom_image_key")
	private String bottomImageKey;

	@Builder(access = AccessLevel.PRIVATE)
	private Collection(UUID eventId, Instant collectedAt, Instant receivedAt,
		Species species, Float depthM, String frontImageKey, String bottomImageKey) {
		this.eventId = eventId;
		this.collectedAt = collectedAt;
		this.receivedAt = receivedAt;
		this.species = species;
		this.depthM = depthM;
		this.frontImageKey = frontImageKey;
		this.bottomImageKey = bottomImageKey;
	}

	public static Collection of(UUID eventId, Instant collectedAt, Instant receivedAt,
		Species species, Float depthM, String frontImageKey, String bottomImageKey) {
		return Collection.builder()
			.eventId(Objects.requireNonNull(eventId))
			.collectedAt(Objects.requireNonNull(collectedAt))
			.receivedAt(Objects.requireNonNull(receivedAt))
			.species(Objects.requireNonNull(species))
			.depthM(depthM)
			.frontImageKey(frontImageKey)
			.bottomImageKey(bottomImageKey)
			.build();
	}
}
