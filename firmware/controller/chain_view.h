#ifndef FROST_CHAIN_VIEW_H
#define FROST_CHAIN_VIEW_H
/* Home-screen signal chain in three sizes (GLOBAL SETTINGS -> DISPLAY ->
 * SIGNAL CHAIN). SMALL: every block in a 3x3 grid. MEDIUM: the 2x3 grid,
 * one page of six blocks at a time (PARA selection scrolls the pages). LARGE:
 * the selected block large in the centre, its neighbours either side, page
 * dots below. All blocks have rounded corners. Works for any block count up
 * to FROST_CHAIN_VIEW_MAX. Needs pixel/rect/line/text/length (draw.h), the
 * colours BG/INK/FOCUS/WIRE/MUTED, effect_color() and the control catalog. */
enum { FROST_CHAIN_SMALL, FROST_CHAIN_MEDIUM, FROST_CHAIN_LARGE, FROST_CHAIN_SIZES };
#define FROST_CHAIN_VIEW_MAX 9u
typedef struct {
    const uint8_t *types,*enabled,*order;   /* per stable slot id; order[position] = slot id */
    unsigned count,selected;                 /* blocks, selected slot id */
} FrostChainShow;
static void text_big(int x,int y,const char *str,uint16_t color,int scale)
{
    for(;*str;++str,x+=6*scale){unsigned c=(unsigned char)*str,col,row;int a,b;if(c>='a' && c<='z')c-=32;if(c<32 || c>90)continue;
        for(col=0;col<5;++col)for(row=0;row<7;++row)if(frost_font[c-32][col]&(1u<<row))
            for(a=0;a<scale;++a)for(b=0;b<scale;++b)pixel(x+(int)col*scale+a,y+(int)row*scale+b,color);}
}
static void text_bold(int x,int y,const char *str,uint16_t color)
{
    for(;*str;++str,x+=7){unsigned c=(unsigned char)*str,col,row;
        if(c>='a' && c<='z')c-=32;if(c<32 || c>90)continue;
        for(col=0;col<5;++col)for(row=0;row<7;++row)if(frost_font[c-32][col]&(1u<<row)){
            pixel(x+(int)col,y+(int)row,color);pixel(x+(int)col+1,y+(int)row,color);
        }
    }
}
/* Corner inset of row j (0 = the edge row) for radius r: a quarter circle. */
static int chain_inset(int j,int r)
{int d=2*(r-j)-1,s=0;if(j>=r)return 0;while(4*(s+1)*(s+1)<=4*r*r-d*d)++s;return r-s;}
static void round_fill(int x,int y,int w,int h,int r,uint16_t color)
{int j;for(j=0;j<h;++j){int k=chain_inset(j<h-1-j?j:h-1-j,r);rect(x+k,y+j,w-2*k,1,color);}}
/* A rounded box: edge colour, then the fill inside it (edge one pixel wide). */
static void round_box(int x,int y,int w,int h,int r,uint16_t fill,uint16_t edge)
{round_fill(x,y,w,h,r,edge);round_fill(x+1,y+1,w-2,h-2,r>1?r-1:0,fill);}
static uint16_t chain_dim(uint16_t c)   /* half brightness, either RGB565 byte order */
{
#ifdef UI_PANEL
    c=(uint16_t)((c>>8)|(c<<8));
#endif
    c=(uint16_t)((c>>1)&0x7befu);
#ifdef UI_PANEL
    c=(uint16_t)((c>>8)|(c<<8));
#endif
    return c;
}
#define CHAIN_DOT COLOR(58,72,92)
/* A round 5x5 dot. */
static void chain_dot(int x,int y,uint16_t color)
{rect(x+1,y,3,1,color);rect(x,y+1,5,3,color);rect(x+1,y+4,3,1,color);}
static unsigned chain_position(const FrostChainShow *v,unsigned slot)
{unsigned i;for(i=0;i<v->count;++i)if(v->order[i]==slot)return i;return 0;}
/* The block's label on the chain says what the block does, not which model it is (the footer has the model's full
 * name): OV, DST, DLY, REV, MOD, AMP, IR, EQ, CMP... at most 4 letters, drawn twice as big. By category, with the
 * effects whose job differs from their category's (a compressor in DYNAMICS, a wah in MODULATION...) named here.
 * An empty block shows "+". */
static const char *chain_tag(unsigned type)
{
    static const char *const by_category[FROST_CATEGORIES]={"OV","DST","DLY","REV","MOD","DYN","UTL","AMP","PIT"};
    static const struct { uint8_t type; char tag[5]; } tags[]={
        {0,"VOL"},{1,"GATE"},{2,"EQ"},{3,"IR"},{37,"HPF"},{38,"LPF"},{44,"ACO"},            /* utility */
        {29,"CMP"},{30,"CMP"},{36,"CMP"},{31,"EQ"},{59,"EQ"},{32,"NR"},{35,"NR"},{58,"SWL"},  /* dynamics */
        {40,"BST"},{57,"BST"},                                                              /* boosts among the overdrives */
        {43,"FUZ"},{56,"FUZ"},{65,"FUZ"},{54,"BIT"},                                         /* fuzzes, bit crusher */
        {39,"WAH"},{67,"WAH"},{27,"TRM"},{55,"TRM"},{52,"ROT"},{53,"RING"},                  /* modulation */
        {33,"NAM"},{28,"OCT"},{34,"DROP"},{66,"BASS"}};
    unsigned i;
    if(type==FROST_EMPTY)return "+";
    for(i=0;i<sizeof tags/sizeof tags[0];++i)if(tags[i].type==type)return tags[i].tag;
    return type==FROST_IR?"IR":by_category[frost_type_category(type)];
}
/* An effect's name in the lists (effect picker), at most 11 letters so it fits one row of the big font beside the
 * star: the catalog's names shortened by hand (overdrives lose their "OD"). The website keeps the full names. */
static const char *screen_name(unsigned type)
{
    static const char *const names[]={
        "INPUT GAIN","NOISE GATE","3-BAND EQ","CABINET IR","OVERDRIVE","MONO DELAY","MONO CHORUS","MONO FLANGE",
        "MONO REVERB","SCREAM MID","BLUE CRUNCH","GOLD HORSE","BRIT BREAK","OBSESSIVE","ORANGE BOX","MOUSE DIST",
        "PLUS DIST","DIGI DELAY","BBD DELAY","SPACE VERB","TUBE SPRING","SCRIPT PHSR","WARM CHORUS","ELEC LADY",
        "JET FLANGER","PHOTO VIBE","WARBLE VIB","TREMOLO","POLY OCTAVE","SQUASH COMP","BLEND COMP","7-BAND EQ",
        "NOISE SUPP","NAM CAPTURE","DROP TUNE","ADAPT SUPP","3-BAND COMP","HIGH PASS","LOW PASS","AUTO WAH",
        "TREB RANGER","FOXY PHASER","TAPE ECHO","ROUND FACE","ACOUSTIC","US DELUXE","US DOUBLE","BRIT CHIME",
        "JAZZ 120","BRIT 800","CALI HIGH","BROWN SOUND","ROTARY SPKR","RING MOD","BIT CRUSHER","HARM TREM",
        "BIG PI FUZZ","CLEAN BOOST","VOL SWELL","CALI EQ","PING PONG","SUPER LEAD","SUPR YELLOW","MEGA METAL",
        "SWEDISH SAW","BLAST FUZZ","BASS SIM","CLASSIC WAH"};
    if(type==FROST_EMPTY)return "EMPTY";
    return type<sizeof names/sizeof names[0]?names[type]:frost_control_find(type)->name;   /* a new effect: list_row cuts it */
}
/* Twice-size letters, 1 px apart at that size (11 px a letter): four fit a 48 px block with a margin. */
static void text_tag(int x,int y,const char *str,uint16_t color)
{
    for(;*str;++str,x+=11){unsigned c=(unsigned char)*str,col,row;if(c>='a' && c<='z')c-=32;if(c<32 || c>90)continue;
        for(col=0;col<5;++col)for(row=0;row<7;++row)if(frost_font[c-32][col]&(1u<<row))rect(x+(int)col*2,y+(int)row*2,2,2,color);}
}
/* One block in a grid: rounded box, focus ring when selected, its 4-letter tag (tall, big or bold by block height). */
static void chain_grid_block(const FrostChainShow *v,unsigned slot,int x,int y,int w,int h)
{
    unsigned type=v->types[slot],empty=type==FROST_EMPTY,on=!empty && v->enabled[slot];
    uint16_t color=empty?WIRE:effect_color(type),ink=on?effect_ink(type):empty?MUTED:INK;const char *name=chain_tag(type);   /* off: white tag in the outline */
    int n=(int)length(name);
    if(slot==v->selected){round_fill(x-3,y-3,w+6,h+6,5,FOCUS);round_fill(x-1,y-1,w+2,h+2,4,BG);}
    round_box(x,y,w,h,3,on?color:BG,color);
    if(h>=18)   /* the double-size font, as wide as it is tall (the lists use it too), centred in the block */
        text_tag(x+(w-(n*11-1)+1)/2,y+(h-14)/2,name,ink);
    else text_bold(x+(w-n*7+1)/2,y+(h-7)/2,name,ink);
}
static void chain_small(const FrostChainShow *v)
{
    /* All nine blocks: 48 x 18, 3 px apart, rows 15..32, 36..53, 57..74, no footer. Snake order: row 0 left to right,
     * row 1 right to left, row 2 left to right. */
    static const int xs[3]={3,56,109},ys[3]={15,36,57};unsigned i;
    for(i=0;i<v->count && i<9u;++i){
        unsigned row=i/3u,col=row&1u?2u-i%3u:i%3u;int x=xs[col],y=ys[row];
        if(i+1u<v->count && i%3u!=2u){if(row&1u)arrow(x-1,y+9,x-5,y+9);else arrow(x+48,y+9,x+52,y+9);}
        if(i+1u<v->count && i%3u==2u)line(x+24,y+18,x+24,y+20,WIRE);
        chain_grid_block(v,v->order[i],x,y,48,18);
    }
}
static void chain_medium(const FrostChainShow *v)
{
    /* 48 x 28 blocks, 5 px apart, no footer: as big as the room allows with the focus ring (3 px) clear of the
     * screen edges and of the title bar (0..12). Rows 16..43 and 49..76; the page is the selected block's (the
     * title bar shows the page dots, chain_page_dots). */
    static const int xy[6][2]={{3,16},{56,16},{109,16},{109,49},{56,49},{3,49}};
    unsigned first=chain_position(v,v->selected)/6u*6u,i;
    for(i=0;i<6u && first+i<v->count;++i){
        unsigned last=first+i+1u>=v->count;
        if(!last){
            if(i==0)arrow(51,30,55,30);else if(i==1)arrow(104,30,108,30);else if(i==2)arrow(133,44,133,48);
            else if(i==3)arrow(108,62,104,62);else if(i==4)arrow(55,62,51,62);
        }
        chain_grid_block(v,v->order[first+i],xy[i][0],xy[i][1],48,28);
    }
}
/* MEDIUM's page dots in the title bar, just left of the DSP meter (x 108), when the title text (ending at x `end`)
 * leaves room for them. */
static void chain_page_dots(const FrostChainShow *v,int end)
{
    unsigned page=chain_position(v,v->selected)/6u,pages=(v->count+5u)/6u,i;
    int x0=106-(int)pages*7;
    if(pages<2u || end+5>x0)return;
    for(i=0;i<pages;++i)chain_dot(x0+(int)i*7,4,i==page?INK:CHAIN_DOT);
}
static void chain_large_side(const FrostChainShow *v,unsigned slot,int x)
{
    /* a neighbour: 26 x 33, its tag (big when it fits), lit in its colour when on, outlined when off */
    unsigned type=v->types[slot],empty=type==FROST_EMPTY,on=!empty && v->enabled[slot];
    uint16_t color=empty?WIRE:effect_color(type),ink=on?effect_ink(type):empty?MUTED:INK;const char *t=chain_tag(type);int n=(int)length(t);
    round_box(x,26,26,33,4,on?color:BG,color);
    if(n*11-1<=22)text_tag(x+(26-(n*11-1)+1)/2,36,t,ink);
    else if(n*7-1<=24)text_bold(x+(26-(n*7-1)+1)/2,39,t,ink);
    else text(x+(26-(n*6-1)+1)/2,39,t,ink);
}
static void chain_large(const FrostChainShow *v)
{
    /* the selected block big in the centre (its tag three times the font, its name under it), its neighbours either
     * side, one dot a block at the bottom; no footer */
    unsigned pos=chain_position(v,v->selected),slot=v->selected,type=v->types[slot],empty=type==FROST_EMPTY,on=!empty && v->enabled[slot],i;
    uint16_t color=empty?WIRE:effect_color(type),ink=on?effect_ink(type):empty?MUTED:INK;
    if(pos>0u){arrow(29,42,33,42);chain_large_side(v,v->order[pos-1u],2);}
    if(pos+1u<v->count){arrow(127,42,131,42);chain_large_side(v,v->order[pos+1u],132);}
    round_fill(32,13,96,60,6,FOCUS);round_fill(34,15,92,56,5,BG);   /* the selection ring */
    round_box(35,16,90,54,5,on?color:BG,color);
    {const char *tag=chain_tag(type),*name=empty?"EMPTY":screen_name(type);int n=(int)length(tag),m=(int)length(name),top=16+(54-(21+5+7))/2;
        text_big(80-(n*18-3)/2,top,tag,ink,3);
        if(!empty){if(m*7-1<=86)text_bold(80-(m*7-1)/2,top+26,name,ink);else text(80-(m*6-1)/2,top+26,name,ink);}}
    {   /* one dot a block, the selected one white */
        int w=(int)v->count*9-4,x0=80-w/2;
        for(i=0;i<v->count;++i)chain_dot(x0+(int)i*9,74,i==pos?INK:CHAIN_DOT);
    }
}
/* Draws the chain area (rows 13..79); the caller draws the title row. No size has a footer any more. */
static void chain_view_draw(const FrostChainShow *v,unsigned size)
{
    if(size==FROST_CHAIN_SMALL)chain_small(v);
    else if(size==FROST_CHAIN_LARGE)chain_large(v);
    else chain_medium(v);
}
#endif
