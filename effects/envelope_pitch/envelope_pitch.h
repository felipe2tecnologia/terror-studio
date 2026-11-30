#ifndef FROST_ENVELOPE_PITCH_H
#define FROST_ENVELOPE_PITCH_H
#include "../modulation/modulation.h"
#include "../common/pitch_shift.h"
#include <stdint.h>

/* One reader, bidirectional pitch shifting. The audio history lives in the
 * exclusive modulation workspace; only compact per-slot state stays here. */
typedef struct {
    FrostModulation *ring;
    FrostPsInput in;    /* the octave pedal's input stage: filters and pick-attack detector */
    FrostPsSplicer head;
    float envelope, wet;
    uint32_t noise;
    unsigned direction; /* 0 idle, 1 raising, 2 lowering */
} FrostEnvPitch;

void frost_envpitch_reset(FrostEnvPitch *s);
float frost_envpitch_sample(FrostEnvPitch *s,float input,const float *p);
#endif
