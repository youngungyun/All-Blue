package com.ssafy.allblue.mock.service;

import java.util.random.RandomGenerator;

import com.ssafy.allblue.common.domain.Quaternion;
import com.ssafy.allblue.common.domain.RcCommand;
import com.ssafy.allblue.common.domain.Species;

/**
 * 로봇이 천천히 움직이는 것처럼 보이도록 RC 명령, 자세, 수심을 이전 값에서 조금씩 바꿔 만든다.
 * 수거할 종도 여기서 고른다. 상태 생성(0.5초)과 수거 생성이 서로 다른 스레드에서 부르므로 메서드를 동기화한다.
 */
public class MockRobotMotion {

	static final double MIN_DEPTH = 0.5;
	static final double MAX_DEPTH = 5.0;
	static final double MAX_TILT = 0.3;
	/** RC 명령을 유지하는 상태 개수. 0.5초 주기라 3초마다 바뀐다. */
	static final int RC_HOLD_SAMPLES = 6;

	private static final double DEPTH_STEP = 0.05;
	private static final double TURN_STEP = 0.08;
	private static final double NOISE = 0.02;
	/** 전진이 가장 자연스러워 보여서 더 자주 고른다. */
	private static final RcCommand[] RC_CHOICES = {
		RcCommand.FORWARD, RcCommand.FORWARD, RcCommand.FORWARD,
		RcCommand.LEFT, RcCommand.RIGHT, RcCommand.UP, RcCommand.DOWN,
		RcCommand.BACKWARD, RcCommand.STOP
	};

	private final RandomGenerator random;

	private double depth = 2.0;
	private double yaw;
	private double pitch;
	private double roll;
	private RcCommand rc = RcCommand.STOP;
	private int samples;

	public MockRobotMotion(RandomGenerator random) {
		this.random = random;
	}

	/**
	 * 다음 로봇 상태를 만든다. 수심은 {@link #MIN_DEPTH}~{@link #MAX_DEPTH} m, 기울기는 ±{@link #MAX_TILT} rad 안에 둔다.
	 */
	public synchronized Sample next() {
		if (samples % RC_HOLD_SAMPLES == 0) {
			rc = RC_CHOICES[random.nextInt(RC_CHOICES.length)];
		}
		samples++;

		yaw += turn(rc) + noise();
		pitch = clamp(pitch * 0.9 + noise(), -MAX_TILT, MAX_TILT);
		roll = clamp(roll * 0.9 + noise(), -MAX_TILT, MAX_TILT);
		depth = clamp(depth + dive(rc) + noise(), MIN_DEPTH, MAX_DEPTH);
		return new Sample((float)depth, toQuaternion(yaw, pitch, roll), rc);
	}

	/**
	 * 가장 최근 상태의 수심(m). 수거 기록의 수심으로 쓴다.
	 */
	public synchronized float depth() {
		return (float)depth;
	}

	/**
	 * 이번에 수거할 종을 같은 확률로 고른다.
	 */
	public synchronized Species nextSpecies() {
		var values = Species.values();
		return values[random.nextInt(values.length)];
	}

	private double noise() {
		return (random.nextDouble() - 0.5) * 2 * NOISE;
	}

	private static double turn(RcCommand rc) {
		return switch (rc) {
			case LEFT -> -TURN_STEP;
			case RIGHT -> TURN_STEP;
			default -> 0;
		};
	}

	private static double dive(RcCommand rc) {
		return switch (rc) {
			case UP -> -DEPTH_STEP;
			case DOWN -> DEPTH_STEP;
			default -> 0;
		};
	}

	private static double clamp(double value, double min, double max) {
		return Math.max(min, Math.min(max, value));
	}

	/**
	 * Z(yaw)-Y(pitch)-X(roll) 순서의 오일러 각을 단위 쿼터니언으로 바꾼다.
	 */
	static Quaternion toQuaternion(double yaw, double pitch, double roll) {
		double cy = Math.cos(yaw / 2);
		double sy = Math.sin(yaw / 2);
		double cp = Math.cos(pitch / 2);
		double sp = Math.sin(pitch / 2);
		double cr = Math.cos(roll / 2);
		double sr = Math.sin(roll / 2);
		return new Quaternion(
			(float)(cr * cp * cy + sr * sp * sy),
			(float)(sr * cp * cy - cr * sp * sy),
			(float)(cr * sp * cy + sr * cp * sy),
			(float)(cr * cp * sy - sr * sp * cy)
		);
	}

	public record Sample(float depthM, Quaternion q, RcCommand rc) {
	}
}
