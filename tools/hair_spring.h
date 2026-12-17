// hair_spring.h - the villager hair spring rule (hair plan stage 3, 27 Nov 2026). Plain C++17, no engine types, no clock,
// no randomness: the same inputs give the same numbers on gcc, clang and MSVC (fingerprint pinned by the self-test).
// Standard spring-bone rule (as in VRM SpringBone): each hair bone's tip keeps its own velocity (lag, swing), is pulled back
// toward where the bone would point if it were rigid (stiffness), is pulled toward "down", keeps its length, and is pushed
// out of a few capsules on the body. Fixed step: the caller always steps by the same dt (default 1/120 s), whatever the frame
// rate. "Down" is a vector given by the caller each step: toward the planet's centre at the villager's place, never a world axis.
// Gravity is counted relative to the rest pose: in the rest pose the hair stays exactly in its authored (approved) shape; only
// a change of down relative to the bone (a bent head, lying down, being held upside down) pulls it.
#pragma once
#include <cmath>
#include <vector>
#include <cstdint>
namespace HairSpring {
struct V3 { double x = 0, y = 0, z = 0; };
struct Q4 { double x = 0, y = 0, z = 0, w = 1; };
inline V3 operator+(V3 a, V3 b) { return {a.x + b.x, a.y + b.y, a.z + b.z}; }
inline V3 operator-(V3 a, V3 b) { return {a.x - b.x, a.y - b.y, a.z - b.z}; }
inline V3 operator*(V3 a, double s) { return {a.x * s, a.y * s, a.z * s}; }
inline double Dot(V3 a, V3 b) { return a.x * b.x + a.y * b.y + a.z * b.z; }
inline V3 Cross(V3 a, V3 b) { return {a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x}; }
inline double Len(V3 a) { return std::sqrt(Dot(a, a)); }
inline V3 Norm(V3 a) { double l = Len(a); return l > 1e-12 ? a * (1.0 / l) : V3{0, 1, 0}; }
inline Q4 Mul(Q4 a, Q4 b) { return {a.w * b.x + a.x * b.w + a.y * b.z - a.z * b.y, a.w * b.y - a.x * b.z + a.y * b.w + a.z * b.x,
                                    a.w * b.z + a.x * b.y - a.y * b.x + a.z * b.w, a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z}; }
inline Q4 Conj(Q4 a) { return {-a.x, -a.y, -a.z, a.w}; }
inline V3 Rot(Q4 q, V3 v) { V3 u{q.x, q.y, q.z}; V3 t = Cross(u, v) * 2.0; return v + t * q.w + Cross(u, t); }
inline Q4 QNorm(Q4 q) { double l = std::sqrt(q.x * q.x + q.y * q.y + q.z * q.z + q.w * q.w); return {q.x / l, q.y / l, q.z / l, q.w / l}; }
inline Q4 FromTo(V3 a, V3 b) {           // shortest turn taking unit a onto unit b
    double d = Dot(a, b); V3 c = Cross(a, b);
    if (d < -0.999999) { V3 ax = Cross(a, std::fabs(a.x) < 0.9 ? V3{1, 0, 0} : V3{0, 1, 0}); ax = Norm(ax); return {ax.x, ax.y, ax.z, 0}; }
    return QNorm({c.x, c.y, c.z, 1.0 + d});
}
inline Q4 QPow(Q4 q, double w) {        // the same turn scaled by w (0..1), about the same axis
    if (q.w < 0) q = {-q.x, -q.y, -q.z, -q.w};
    double s = std::sqrt(q.x * q.x + q.y * q.y + q.z * q.z); if (s < 1e-12) return {0, 0, 0, 1};
    double a = std::atan2(s, q.w) * w; double k = std::sin(a) / s; return {q.x * k, q.y * k, q.z * k, std::cos(a)};
}
struct Capsule { V3 a, b; double r = 0; };   // world space, given each step (it rides a body bone)
struct Params { double stiffness = 1.0, gravity = 0.9, drag = 0.25, radius = 0.01; };   // gravity: share of the turn toward down (0..1)
struct Chain {
    // rest data, in the root frame (the frame carried rigidly by the head bone); bone i points along its local +Y
    std::vector<Q4> restLocalRot;   // bone i relative to its parent (bone 0: relative to the root frame)
    std::vector<V3> restLocalPos;   // bone i's start in its parent's frame (bone i>0: (0, len[i-1], 0))
    std::vector<double> len;
    std::vector<V3> gRest;          // rest "down" seen in each bone's parent frame (set by Init)
    Params p;
    std::vector<double> capLimit;   // per bone and capsule (bone-major): the most that bone's tip and middle are pushed out (a bone that
                                    // rests on the body, as locks lying on the chest do, may stay as close as it rests; empty = no limit)
    std::vector<double> boneRadius;  // per bone: how far its tip and middle keep off the body (empty = p.radius for all). A thick
                                     // fall rests with its middle a few cm off the skin; keeping that clearance stops its inner side
                                     // sinking into the back when the bone swings toward it (27 Nov)
    // state, world space
    std::vector<V3> tail, prev;
    std::vector<Q4> outRot; std::vector<V3> outPos;   // each bone's world rotation and start, after the last step
    size_t n() const { return len.size(); }
    // put the chain rigid on the root frame (R0, t0) with the rest-pose down gRestWorld
    void Init(Q4 R0, V3 t0, V3 gRestWorld) {
        size_t N = n(); gRest.assign(N, {}); tail.assign(N, {}); prev.assign(N, {}); outRot.assign(N, {}); outPos.assign(N, {});
        Q4 pr = R0; V3 pp = t0; lastRoot = t0;
        for (size_t i = 0; i < N; ++i) {
            gRest[i] = Rot(Conj(pr), gRestWorld);
            V3 h = pp + Rot(pr, restLocalPos[i]); Q4 r = Mul(pr, restLocalRot[i]);
            tail[i] = h + Rot(r, V3{0, len[i], 0}); prev[i] = tail[i]; outRot[i] = r; outPos[i] = h; pr = r; pp = h;
        }
    }
    // one fixed step: the root frame now, "down" now (unit, toward the planet's centre), the body's capsules now
    static constexpr double kAir = 0.002;
    V3 lastRoot;
    void Step(double dt, Q4 R0, V3 t0, V3 g, const Capsule* caps, int nCaps) {
        Q4 pr = R0; V3 pp = t0;
        for (size_t i = 0; i < n(); ++i) {
            V3 h = pp + Rot(pr, restLocalPos[i]); Q4 rig = Mul(pr, restLocalRot[i]); V3 dRig = Rot(rig, V3{0, 1, 0});
            // damping is counted against the head's own move: hair carried at a steady walk does not trail as in a wind (the
            // plain world-space rule did; 27 Nov); only a little air drag acts on the move itself
            V3 cur = tail[i], vRoot = t0 - lastRoot, vel = vRoot * (1.0 - kAir) + ((cur - prev[i]) - vRoot) * (1.0 - p.drag);
            // where the bone wants to point: its rest direction, turned toward the same hang relative to "down" by the share
            // p.gravity (1 = hangs exactly as it rests, whatever the head does; 0 = carried rigidly). A plain constant gravity
            // pull, counted from the rest pose, pushed the back hair forward on a nod (27 Nov)
            Q4 qd = QPow(FromTo(Rot(pr, gRest[i]), g), p.gravity); V3 dT = Rot(qd, dRig);
            V3 nx = cur + vel + dT * (p.stiffness * dt);
            nx = h + Norm(nx - h) * len[i];
            for (int c = 0; c < nCaps; ++c) {
                V3 ab = caps[c].b - caps[c].a; double t = Dot(nx - caps[c].a, ab) / std::fmax(Dot(ab, ab), 1e-12);
                t = t < 0 ? 0 : (t > 1 ? 1 : t); V3 q = caps[c].a + ab * t, d = nx - q; double dl = Len(d), rr = caps[c].r + (boneRadius.empty() ? p.radius : boneRadius[i]);
                if (!capLimit.empty() && capLimit[i * nCaps + c] < rr) rr = capLimit[i * nCaps + c];
                if (dl < rr) { nx = q + Norm(d) * rr; nx = h + Norm(nx - h) * len[i]; }
                // the bone's middle too: a long bone can cut across a curved back while both its ends are outside; the middle is
                // pushed out by turning the bone about its start (the tip moves twice as far)
                V3 m = (h + nx) * 0.5; double tm = Dot(m - caps[c].a, ab) / std::fmax(Dot(ab, ab), 1e-12);
                tm = tm < 0 ? 0 : (tm > 1 ? 1 : tm); V3 qm = caps[c].a + ab * tm, dm = m - qm; double dml = Len(dm);
                if (dml < rr) { nx = nx + Norm(dm) * (2.0 * (rr - dml)); nx = h + Norm(nx - h) * len[i]; }
            }
            prev[i] = cur; tail[i] = nx;
            Q4 r = QNorm(Mul(FromTo(dRig, Norm(nx - h)), rig)); outRot[i] = r; outPos[i] = h; pr = r; pp = h;
        }
        lastRoot = t0;
    }
};
// FNV-1a over the doubles' bytes: the self-test's pinned fingerprint
inline uint64_t Fingerprint(const double* v, size_t n) { uint64_t h = 1469598103934665603ull; const unsigned char* b = (const unsigned char*)v;
    for (size_t i = 0; i < n * sizeof(double); ++i) { h ^= b[i]; h *= 1099511628211ull; } return h; }
}  // namespace HairSpring
