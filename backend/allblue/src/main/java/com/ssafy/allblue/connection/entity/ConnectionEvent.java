package com.ssafy.allblue.connection.entity;

import java.time.Instant;
import java.util.Objects;

import com.ssafy.allblue.common.domain.ConnectionState;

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
import lombok.Getter;
import lombok.NoArgsConstructor;

@Entity
@Table(name = "connection_events")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class ConnectionEvent {

	@Id
	@GeneratedValue(strategy = GenerationType.SEQUENCE,
		generator = "connection_events_generator")
	@SequenceGenerator(
		name = "connection_events_generator",
		sequenceName = "connection_events_id_seq",
		allocationSize = 1
	)
	private Long id;

	@Column(name = "changed_at", nullable = false)
	private Instant changedAt;

	@Enumerated(EnumType.STRING)
	@Column(nullable = false)
	private ConnectionState state;

	private ConnectionEvent(Instant changedAt, ConnectionState state) {
		this.changedAt = changedAt;
		this.state = state;
	}

	public static ConnectionEvent of(Instant changedAt, ConnectionState state) {
		return new ConnectionEvent(
			Objects.requireNonNull(changedAt),
			Objects.requireNonNull(state)
		);
	}
}
