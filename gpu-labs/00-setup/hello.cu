// Lab 0: print what this GPU is, run one tiny kernel, and give Nsight Compute something to profile.
#include <cstdio>
#include <cuda_runtime.h>

#define CHECK(x) do { cudaError_t e = (x); if (e != cudaSuccess) { \
  printf("CUDA error %s at %s:%d\n", cudaGetErrorString(e), __FILE__, __LINE__); return 1; } } while (0)

// Each thread writes its own global index: blockIdx.x * blockDim.x + threadIdx.x,
// the same two lines that start every kernel in the chip course.
__global__ void hello(int *out, int n) {
  int i = blockIdx.x * blockDim.x + threadIdx.x;
  if (i < n) out[i] = i;
}

int main() {
  int dev = 0, sms, clock_khz, mem_khz, bus_bits;
  cudaDeviceProp p;
  CHECK(cudaGetDeviceProperties(&p, dev));
  CHECK(cudaDeviceGetAttribute(&sms, cudaDevAttrMultiProcessorCount, dev));
  CHECK(cudaDeviceGetAttribute(&clock_khz, cudaDevAttrClockRate, dev));
  CHECK(cudaDeviceGetAttribute(&mem_khz, cudaDevAttrMemoryClockRate, dev));
  CHECK(cudaDeviceGetAttribute(&bus_bits, cudaDevAttrGlobalMemoryBusWidth, dev));
  // Peak bandwidth = memory clock x 2 (data moves on both clock edges) x bus width in bytes.
  double peak_gbs = 2.0 * mem_khz * 1e3 * (bus_bits / 8) / 1e9;
  printf("GPU: %s, compute capability %d.%d\n", p.name, p.major, p.minor);
  printf("SMs: %d, SM clock: %.0f MHz\n", sms, clock_khz / 1e3);
  printf("Peak memory bandwidth: %.0f GB/s (%d-bit bus)\n", peak_gbs, bus_bits);

  const int n = 1 << 20;
  int *d, *h = new int[n];
  CHECK(cudaMalloc(&d, n * sizeof(int)));
  hello<<<(n + 255) / 256, 256>>>(d, n);
  CHECK(cudaGetLastError());
  CHECK(cudaMemcpy(h, d, n * sizeof(int), cudaMemcpyDeviceToHost));
  for (int i = 0; i < n; i++) if (h[i] != i) { printf("KERNEL WRONG at %d\n", i); return 1; }
  printf("KERNEL OK: %d threads each wrote their index\n", n);
  cudaFree(d); delete[] h;
  return 0;
}
