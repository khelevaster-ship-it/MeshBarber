// C entry for the offline tools (ctypes): run whole clips of chains in one call.
#include "hair_spring.h"
using namespace HairSpring;
extern "C" {
// chains: nC chains; nb[c] bones each; per bone (flattened over all chains): restRot q(4), restPos(3), len(1); params per chain (4)
// per step s: root frame per chain R0(4) t0(3); down g(3); capsules nK x (a3 b3 r1)
// gRest: rest-pose down (3). out per step per bone: rot(4) pos(3) tail(3)
int hs_run(int nC, const int* nb, const double* bone, const double* par, const double* gRest, int nSteps, double dt,
           const double* roots, const double* gs, int nK, const double* caps, const double* limits, const double* radii, double* out) {
    std::vector<Chain> ch(nC); int k = 0, total = 0, kb = 0;
    for (int c = 0; c < nC; ++c) {
        Chain& C = ch[c]; for (int i = 0; i < nb[c]; ++i, ++k) { const double* b = bone + k * 8;
            C.restLocalRot.push_back({b[0], b[1], b[2], b[3]}); C.restLocalPos.push_back({b[4], b[5], b[6]}); C.len.push_back(b[7]); }
        C.p = {par[c * 4], par[c * 4 + 1], par[c * 4 + 2], par[c * 4 + 3]}; total += nb[c];
        if (limits) C.capLimit.assign(limits + size_t(kb) * nK, limits + size_t(kb + nb[c]) * nK);
        if (radii) C.boneRadius.assign(radii + kb, radii + kb + nb[c]);
        kb += nb[c];
        const double* r = roots + c * 7; C.Init({r[0], r[1], r[2], r[3]}, {r[4], r[5], r[6]}, {gRest[0], gRest[1], gRest[2]});
    }
    std::vector<Capsule> K(nK);
    for (int s = 0; s < nSteps; ++s) {
        for (int j = 0; j < nK; ++j) { const double* q = caps + (size_t(s) * nK + j) * 7; K[j] = {{q[0], q[1], q[2]}, {q[3], q[4], q[5]}, q[6]}; }
        const double* g = gs + s * 3; double* o = out + size_t(s) * total * 10; int m = 0;
        for (int c = 0; c < nC; ++c) { const double* r = roots + (size_t(s) * nC + c) * 7;
            if (s > 0) ch[c].Step(dt, {r[0], r[1], r[2], r[3]}, {r[4], r[5], r[6]}, {g[0], g[1], g[2]}, K.data(), nK);
            for (size_t i = 0; i < ch[c].n(); ++i, ++m) { Q4 q = ch[c].outRot[i]; V3 p = ch[c].outPos[i], t = ch[c].tail[i];
                double* w = o + m * 10; w[0] = q.x; w[1] = q.y; w[2] = q.z; w[3] = q.w; w[4] = p.x; w[5] = p.y; w[6] = p.z; w[7] = t.x; w[8] = t.y; w[9] = t.z; } }
    }
    return total;
}
unsigned long long hs_fingerprint(const double* v, unsigned long long n) { return Fingerprint(v, n); }
}
