/**
 * Parser for the standard BLE Heart Rate Measurement characteristic (0x2A37),
 * which the Polar H10 sends about once per second. Spec: Bluetooth SIG
 * "Heart Rate Service 1.0", section 3.1.
 */

const FLAG_HEART_RATE_IS_UINT16 = 0x01;
/** Bit 1: skin contact detected; only meaningful when bit 2 says the sensor supports it. */
const FLAG_SENSOR_CONTACT_DETECTED = 0x02;
const FLAG_SENSOR_CONTACT_SUPPORTED = 0x04;
const FLAG_ENERGY_EXPENDED_PRESENT = 0x08;
const FLAG_RR_INTERVALS_PRESENT = 0x10;
/** RR intervals are sent in units of 1/1024 s. */
const RR_UNITS_PER_SECOND = 1024;
const MILLISECONDS_PER_SECOND = 1000;

export type SensorContact = 'detected' | 'lost' | 'unknown';

export interface HeartRateMeasurement {
  bpm: number;
  rrIntervalsMs: number[];
  /** Without skin contact the strap keeps repeating its last value; it must not be shown as live. */
  sensorContact: SensorContact;
  /** The raw flags byte, kept with recordings to diagnose strap problems. */
  flags: number;
}

const contactFrom = (flags: number): SensorContact => {
  if (!(flags & FLAG_SENSOR_CONTACT_SUPPORTED)) {
    return 'unknown';
  }
  return flags & FLAG_SENSOR_CONTACT_DETECTED ? 'detected' : 'lost';
};

export const parseHeartRateMeasurement = (value: DataView): HeartRateMeasurement => {
  const flags = value.getUint8(0);
  let offset = 1;

  let bpm: number;
  if (flags & FLAG_HEART_RATE_IS_UINT16) {
    bpm = value.getUint16(offset, true);
    offset += 2;
  } else {
    bpm = value.getUint8(offset);
    offset += 1;
  }

  if (flags & FLAG_ENERGY_EXPENDED_PRESENT) {
    offset += 2;
  }

  const rrIntervalsMs: number[] = [];
  if (flags & FLAG_RR_INTERVALS_PRESENT) {
    for (; offset + 1 < value.byteLength; offset += 2) {
      const rawInterval = value.getUint16(offset, true);
      rrIntervalsMs.push(Math.round((rawInterval / RR_UNITS_PER_SECOND) * MILLISECONDS_PER_SECOND));
    }
  }

  // Some straps (the H10 among them) clear the contact bit while still sending real beats;
  // only a "no contact" report without any beat interval counts as lost contact.
  const reportedContact = contactFrom(flags);
  const sensorContact = reportedContact === 'lost' && rrIntervalsMs.length > 0 ? 'unknown' : reportedContact;
  return { bpm, rrIntervalsMs, sensorContact, flags };
};
