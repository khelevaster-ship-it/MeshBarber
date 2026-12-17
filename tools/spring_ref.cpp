// The approved hair spring core (tools/hair_spring.h, stage 3, 27 Nov 2026) run on a scenario written by
// tools/spring_scenario.js; its answer is what hair/spring.js must give (test/swing_checks.js). Built and run by
// tools/make_spring_ref.sh. Files: little-endian doubles.
//   in:  nC nK nSteps dt | nb[nC] | per bone q(4) p(3) len | per chain params(4) | gRest(3) | limits[bones*nK] | radii[bones]
//        | per step: roots[nC*7] g(3) caps[nK*7]
//   out: per step per bone rot(4) pos(3) tail(3)
#include <cstdio>
#include <vector>
#include "hair_spring_c.cpp"
int main(int argc, char** argv) {
    if (argc < 3) { std::fprintf(stderr, "spring_ref in.bin out.bin\n"); return 2; }
    FILE* f = std::fopen(argv[1], "rb"); if (!f) return 3;
    std::vector<double> d; double x; while (std::fread(&x, 8, 1, f) == 1) d.push_back(x); std::fclose(f);
    size_t k = 0; int nC = (int)d[k++], nK = (int)d[k++], nS = (int)d[k++]; double dt = d[k++];
    std::vector<int> nb(nC); int total = 0; for (int c = 0; c < nC; ++c) { nb[c] = (int)d[k++]; total += nb[c]; }
    const double* bone = &d[k]; k += size_t(total) * 8; const double* par = &d[k]; k += size_t(nC) * 4; const double* gR = &d[k]; k += 3;
    const double* lim = &d[k]; k += size_t(total) * nK; const double* rad = &d[k]; k += total;
    std::vector<double> roots(size_t(nS) * nC * 7), gs(size_t(nS) * 3), caps(size_t(nS) * nK * 7);
    for (int s = 0; s < nS; ++s) {
        for (int i = 0; i < nC * 7; ++i) roots[size_t(s) * nC * 7 + i] = d[k++];
        for (int i = 0; i < 3; ++i) gs[size_t(s) * 3 + i] = d[k++];
        for (int i = 0; i < nK * 7; ++i) caps[size_t(s) * nK * 7 + i] = d[k++];
    }
    std::vector<double> out(size_t(nS) * total * 10);
    hs_run(nC, nb.data(), bone, par, gR, nS, dt, roots.data(), gs.data(), nK, caps.data(), lim, rad, out.data());
    FILE* o = std::fopen(argv[2], "wb"); std::fwrite(out.data(), 8, out.size(), o); std::fclose(o);
    std::printf("%016llx\n", (unsigned long long)hs_fingerprint(out.data(), out.size()));
    return 0;
}
