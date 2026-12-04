/* Frozen scalar reference from before the paired-stage optimization. Test-only:
 * independent substep-by-substep arithmetic detects ordering, clipping, sag and
 * channel-history regressions. Voice tables remain those of the production model. */
static float sl100_reference_sample(FrostSl100 *s,float x,const float *p)
{
    unsigned mode=(unsigned)(p[0]+.5f),ch=mode<2u?0u:mode<4u?1u:2u,bright=mode==1u||mode==3u,sub,j;
    const Sl100Voice *v=&sl100_voice[ch];
    float gain=p[1]*.01f,b=p[2]*.01f,m=p[3]*.01f,t=p[4]*.01f,presence=p[5]*.01f,master=p[6]*.02f;
    float drive=.2f+v->drive*gain*gain,supply,y,a,wet=0.0f,low,mid,high,den,power;
    float aa=ch==2u?SL_AA_LD:SL_AA_CLN;
    if(ch!=s->channel){s->channel=ch;s->zero=frost_soft_clip(v->bias);}
    /* Bright cap: treble around the gain control, strongest at low GAIN. */
    if(bright)x+=(1.6f-1.4f*gain)*frost_hp(&s->bright,x,SL_BRIGHT);
    if(ch==2u)x=frost_hp(&s->tight,x,2.0f*v->in);
    low=.2f+2.4f*b*b;mid=v->mids*(.12f+2.0f*m*m);high=.2f+2.4f*t*t;den=.7f+.25f*b+.2f*t;
    supply=1.0f/(1.0f+v->sag*s->env);power=(.2f+master*master)*v->power*supply;
    for(sub=0;sub<2u;++sub){
        float lo,rest,md;
        y=sub?x:.5f*(s->prev+x);
        y=frost_hp(&s->hp_in,y,v->in)*drive;
        for(j=0;j<v->stages;++j){
            if(j)y=frost_hp(&s->hp[j],y,v->inter)*v->stage;
            if(ch)y=frost_lp(&s->miller[j],y,SL_MILLER);
            y=frost_soft_clip(y+v->bias)-s->zero;
        }
        lo=frost_lp(&s->low,y,v->lowc);rest=y-lo;
        md=frost_lp(&s->mid,rest,v->highc);
        y=(lo*low+md*mid+(rest-md)*high)/den;
        y=frost_soft_clip(y*power)/(.2f+v->power);
        a=y-frost_lp(&s->pres,y,SL_PRES);y+=a*v->pres*2.0f*presence;
        y+=v->depth*frost_lp(&s->bass,y,SL_BASS);
        y=frost_lp(&s->aa[0],y,aa);
        wet+=frost_lp(&s->aa[1],y,aa);
    }
    s->prev=x;y=.5f*wet;
    a=frost_absf(y);s->env+=(a-s->env)*frost_time_ms(a>s->env?20.0f:180.0f);
    y=frost_hp(&s->dc,y,SL_DC);
    return y*v->trim*master*frost_level(p[7]);
}
