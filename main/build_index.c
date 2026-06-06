/* build_index.c — refs.bin -> kdtree.bin. Needs std.libv's vknn.h on the -I path. */
#include "vknn.h"
int main(int argc, char **argv){
    const char *in  = argc>1?argv[1]:"refs.bin";
    const char *out = argc>2?argv[2]:"kdtree.bin";
    FILE *f=fopen(in,"rb"); if(!f){perror("open refs.bin");return 1;}
    int32_t n,dim; if(fread(&n,4,1,f)!=1||fread(&dim,4,1,f)!=1){return 2;}
    if(dim!=VKNN_DIM){fprintf(stderr,"dim mismatch %d\n",dim);return 3;}
    float *pts=(float*)malloc((size_t)n*VKNN_DIM*sizeof(float)); uint8_t *lab=(uint8_t*)malloc(n);
    if(fread(pts,sizeof(float),(size_t)n*VKNN_DIM,f)!=(size_t)n*VKNN_DIM){return 4;}
    if(fread(lab,1,n,f)!=(size_t)n){return 5;}
    fclose(f);
    int nn=vk_build_and_save(pts,lab,n,out);
    fprintf(stderr,"kdtree.bin written: N=%d nodes=%d\n",n,nn);
    return nn<0?6:0;
}
