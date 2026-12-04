/* Host fixture for ENVPITCH's actual DSP kernel. */
#include "../effects/envelope_pitch/envelope_pitch.c"
#ifdef _WIN32
#define API __declspec(dllexport)
#else
#define API
#endif
uint32_t frost_expression_q;   /* effects/wah/wah.c on the pedal: the expression pedal (0 = none yet, else 1 + CC 11) */
static FrostModulation ring;
static FrostEnvPitch state;
API void ep_expression(unsigned q){frost_expression_q=q;}
API void ep_init(void){state.ring=&ring;frost_envpitch_reset(&state);}
API unsigned ep_state_bytes(void){return (unsigned)sizeof(FrostEnvPitch);}
API unsigned ep_history_bytes(void){return (unsigned)sizeof(FrostPsHistory);}
API unsigned ep_modulation_bytes(void){return (unsigned)sizeof(FrostModulation);}
API float ep_map(float env,const float *p){return envpitch_map(env,p);}
API float ep_ratio(float semitones){return envpitch_ratio(semitones);}
API float ep_envelope(void){return state.envelope;}
API void ep_process(const float *x,float *y,unsigned n,const float *p)
{unsigned i;for(i=0;i<n;++i)y[i]=frost_envpitch_sample(&state,x[i],p);}
