#ifndef FROST_KNOB_VIEW_H
#define FROST_KNOB_VIEW_H
/* Block settings as knobs (slot_editor.h render): three numeric parameters a page, each a knob in the effect's colour
 * on a grey 270-degree track, its name over it, the selected one framed in the effect's colour. Integer maths only
 * (no float or libm on the controller). Needs pixel/rect/line/text/length (draw.h), text_bold, round_box,
 * round_fill, chain_dim (chain_view.h) and the colours BG/INK. */

/* sin(d) * 1024 for d = 0..90 degrees */
static const uint16_t knob_sin_q10[91]={
    0,18,36,54,71,89,107,125,143,160,178,195,213,230,248,265,282,299,316,333,350,367,384,
    400,416,433,449,465,481,496,512,527,543,558,573,587,602,616,630,644,658,672,685,698,711,724,
    737,749,761,773,784,796,807,818,828,839,849,859,868,878,887,896,904,912,920,928,935,943,949,
    956,962,968,974,979,984,989,994,998,1002,1005,1008,1011,1014,1016,1018,1020,1022,1023,1023,1024,1024};
static int knob_sin(int d)   /* d in degrees, any value */
{d%=360;if(d<0)d+=360;return d<=90?knob_sin_q10[d]:d<=180?knob_sin_q10[180-d]:d<=270?-(int)knob_sin_q10[d-180]:-(int)knob_sin_q10[360-d];}
/* The point at angle `a` (0 = straight up, clockwise) and radius r around (cx, cy). */
static void knob_point(int cx,int cy,int a,int r,int *x,int *y)
{*x=cx+(knob_sin(a)*r+(knob_sin(a)>=0?512:-512))/1024;*y=cy-(knob_sin(a+90)*r+(knob_sin(a+90)>=0?512:-512))/1024;}
static void knob_disc(int cx,int cy,int r,uint16_t color)
{int dy;for(dy=-r;dy<=r;++dy){int dx=0;while((dx+1)*(dx+1)+dy*dy<=r*r+r)++dx;rect(cx-dx,cy+dy,2*dx+1,1,color);}}
static void knob_ring(int cx,int cy,int r,uint16_t color)
{int a;for(a=0;a<360;a+=4){int x,y;knob_point(cx,cy,a,r,&x,&y);pixel(x,y,color);}}
#define KNOB_TRACK COLOR(52,60,72)
/* One knob: centre (cx, cy), `permille` 0..1000 of its range, `R` the outer radius of its track (the track is 3 px
 * wide, R-2..R; the body is two thirds of R; the pointer reaches the body's edge). */
static void knob_draw(int cx,int cy,unsigned permille,uint16_t color,uint16_t ink,int R)
{
    int a,r,x,y,at=-135+(int)(permille>1000u?1000u:permille)*270/1000,body=R*2/3;
    for(a=-135;a<=135;a+=2)for(r=R-2;r<=R;++r){knob_point(cx,cy,a,r,&x,&y);pixel(x,y,KNOB_TRACK);}
    for(r=-1;r<=1;++r){knob_point(cx,cy,-135+135*(r+1),R,&x,&y);rect(x-1,y-1,2,2,KNOB_TRACK);}   /* ends and the middle mark */
    for(a=at-4;a<=at+4;a+=2)for(r=R-3;r<=R+1;++r){knob_point(cx,cy,a,r,&x,&y);pixel(x,y,color);}  /* the value mark on the track */
    knob_disc(cx,cy,body,color);
    knob_ring(cx,cy,body-3,chain_dim(color));
    for(r=0;r<=body-1;++r){knob_point(cx,cy,at,r,&x,&y);rect(x,y,2,2,ink);}                       /* the pointer, 2 px wide */
}
#endif
