#ifndef FROST_AMP_CLIP_H
#define FROST_AMP_CLIP_H
#include "filters.h"
/* Shared 2x amp-stage arithmetic; no state or new oversampling buffers. */
#if defined(__GNUC__) && !defined(__clang__)
#define FROST_AMP_CLIP_OPT __attribute__((optimize("fp-contract=off")))
#else
#define FROST_AMP_CLIP_OPT
#endif
/* Two soft clips (x(27+x^2)/(27+9x^2), +-1 beyond +-3) sharing one divide:
 * a/b, c/d = a*d/(b*d), c*b/(b*d). Same curve as frost_soft_clip within
 * float rounding; the denominators stay in [27,108], so b*d cannot overflow. */
FROST_FINLINE FROST_AMP_CLIP_OPT void frost_amp_clip2(float *u,float *v)
{
    float x=*u,y=*v,nx,dx,ny,dy,r;
    if(x>3.0f){nx=1.0f;dx=1.0f;}else if(x< -3.0f){nx=-1.0f;dx=1.0f;}else{float x2=x*x;nx=x*(27.0f+x2);dx=27.0f+9.0f*x2;}
    if(y>3.0f){ny=1.0f;dy=1.0f;}else if(y< -3.0f){ny=-1.0f;dy=1.0f;}else{float y2=y*y;ny=y*(27.0f+y2);dy=27.0f+9.0f*y2;}
    r=1.0f/(dx*dy);*u=nx*dy*r;*v=ny*dx*r;
}
/* The same pair for the biased triode stages, returning clip(x)-clip(bias)
 * as (n*K-nb*d)/(d*K) with K, nb the bias's denominator and numerator: it
 * is exactly 0 when x equals the bias, so silence stays exactly silent. */
FROST_FINLINE FROST_AMP_CLIP_OPT void frost_amp_clip2b(float *u,float *v,float bias,float K,float nb)
{
    float x=*u+bias,y=*v+bias,nx,dx,ny,dy,r;
    if(x>3.0f){nx=1.0f;dx=1.0f;}else if(x< -3.0f){nx=-1.0f;dx=1.0f;}else{float x2=x*x;nx=x*(27.0f+x2);dx=27.0f+9.0f*x2;}
    if(y>3.0f){ny=1.0f;dy=1.0f;}else if(y< -3.0f){ny=-1.0f;dy=1.0f;}else{float y2=y*y;ny=y*(27.0f+y2);dy=27.0f+9.0f*y2;}
    nx=nx*K-nb*dx;ny=ny*K-nb*dy;dx*=K;dy*=K;
    r=1.0f/(dx*dy);*u=nx*dy*r;*v=ny*dx*r;
}
#endif
