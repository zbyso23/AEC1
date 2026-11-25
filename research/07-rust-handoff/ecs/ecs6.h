#ifndef ECS6_H
#define ECS6_H
#include <stdint.h>
#include <stddef.h>
#ifdef __cplusplus
extern "C" {
#endif
enum { ECS6_OK=0, ECS6_TRUNCATED=1, ECS6_CORRUPT=2, ECS6_UNSUPPORTED=3, ECS6_CAPACITY=4, ECS6_ARGUMENT=5 };
#define ECS6_ALL_RESEARCH ((UINT64_C(1)<<24)|(UINT64_C(1)<<63)|UINT64_C(1)|(UINT64_C(3)<<7)|(UINT64_C(4095)<<11))
#define ECS6_STRUCTURAL ((UINT64_C(1)<<63)|UINT64_C(1))
int ecs6_init(void);
int ecs6_info(const uint8_t*,size_t,size_t*,size_t*,size_t*);
int ecs6_decode(const uint8_t*,size_t,int16_t*,size_t,int16_t*,size_t,uint64_t,size_t*,size_t*);
#ifdef __cplusplus
}
#endif
#endif
