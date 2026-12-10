// Lab 1: the ball, in CUDA. You write the kernel; everything else is done.
// Build and run through ./run.sh, which checks your predictions are written first.
#include <algorithm>
#include <chrono>
#include <cstdio>
#include <cstdlib>
#include <vector>
#include <cuda_runtime.h>

#define CHECK(x) do { cudaError_t e = (x); if (e != cudaSuccess) { \
  printf("CUDA error %s at %s:%d\n", cudaGetErrorString(e), __FILE__, __LINE__); exit(1); } } while (0)

// ---------------------------------------------------------------- your kernel
// One thread per pixel, as on the chip. Pixel i is row i / n, column i % n.
// Write the byte for pixel i to out[i], following the rule in README.md (and reference.py).
// Threads past the last pixel must write nothing.
__global__ void ball(unsigned char *out, int n) {
  // TODO
}
// ----------------------------------------------------------------------------

int main(int argc, char **argv) {
  int n = argc > 1 ? atoi(argv[1]) : 16;
  long long pixels = (long long)n * n;
  int threads = 256, blocks = (int)((pixels + threads - 1) / threads);
  unsigned char *d;
  CHECK(cudaMalloc(&d, pixels));
  CHECK(cudaMemset(d, 7, pixels));               // 7 is never a right answer, so a pixel nobody wrote shows up

  ball<<<blocks, threads>>>(d, n);              // first launch: warms up the GPU, not timed
  CHECK(cudaGetLastError());
  CHECK(cudaDeviceSynchronize());

  // Time 20 launches two ways, and report the median of each.
  //   kernel: GPU events around the launch, the time the GPU spends on it
  //   launch to finish: the host's clock around launch + wait, what a program calling it sees
  cudaEvent_t a, b; cudaEventCreate(&a); cudaEventCreate(&b);
  std::vector<float> gpu_us, host_us;
  for (int r = 0; r < 20; r++) {
    auto t0 = std::chrono::high_resolution_clock::now();
    cudaEventRecord(a);
    ball<<<blocks, threads>>>(d, n);
    cudaEventRecord(b);
    CHECK(cudaEventSynchronize(b));
    auto t1 = std::chrono::high_resolution_clock::now();
    float ms; cudaEventElapsedTime(&ms, a, b);
    gpu_us.push_back(ms * 1000);
    host_us.push_back(std::chrono::duration<float, std::micro>(t1 - t0).count());
  }
  std::sort(gpu_us.begin(), gpu_us.end()); std::sort(host_us.begin(), host_us.end());

  std::vector<unsigned char> h(pixels);
  CHECK(cudaMemcpy(h.data(), d, pixels, cudaMemcpyDeviceToHost));
  char name[64]; snprintf(name, sizeof name, "ball_%d.raw", n);
  FILE *f = fopen(name, "wb"); fwrite(h.data(), 1, pixels, f); fclose(f);
  printf("n=%d pixels=%lld blocks=%d kernel_us=%.2f launch_to_finish_us=%.2f out=%s\n",
         n, pixels, blocks, gpu_us[10], host_us[10], name);
  cudaFree(d);
  return 0;
}
