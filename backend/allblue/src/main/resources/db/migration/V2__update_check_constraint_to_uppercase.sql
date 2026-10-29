ALTER TABLE connection_events
	DROP CONSTRAINT connection_events_state_check;

ALTER TABLE connection_events
	ADD CONSTRAINT check_connection_events_state
		CHECK (state IN ('NORMAL', 'DELAYED', 'DISCONNECTED', 'UNKNOWN'));

ALTER TABLE robot_states
	DROP CONSTRAINT robot_states_rc_check;

ALTER TABLE robot_states
	ADD CONSTRAINT check_robot_states_rc
		CHECK (rc IN ('FORWARD', 'BACKWARD', 'LEFT', 'RIGHT', 'UP', 'DOWN', 'STOP', 'NO_SIGNAL'));
