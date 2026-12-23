// Local build tool, C++17. Visibility of a rigid carving from area lights.
// Work in metres and trace the actual two-sided triangles. The directions
// form a spherical Fibonacci lattice shared by all surface samples.
#include <algorithm>
#include <array>
#include <atomic>
#include <cmath>
#include <cstdint>
#include <cstdio>
#include <thread>
#include <vector>

using namespace std;

struct V {
  float x, y, z;
  V operator-(V b) const { return {x-b.x, y-b.y, z-b.z}; }
  V operator+(V b) const { return {x+b.x, y+b.y, z+b.z}; }
  V operator*(float k) const { return {x*k,y*k,z*k}; }
  V cross(V b) const { return {y*b.z-z*b.y, z*b.x-x*b.z, x*b.y-y*b.x}; }
  float dot(V b) const { return x*b.x+y*b.y+z*b.z; }
  float at(int i) const { return i==0 ? x : i==1 ? y : z; }
};

struct Ray {
  V d, inv;
  array<float, 12> weight;
};

struct Facet {
  V a, u, v;
  V centre() const { return a+(u+v)*(1.f/3.f); }
  bool hit(V p, V d) const {
    V q=d.cross(v);
    float det=u.dot(q);
    if (fabsf(det)<1.e-14f) return false;
    V t=p-a;
    float x=q.dot(t)/det;
    if (x<0 || x>1) return false;
    V r=t.cross(u);
    float y=d.dot(r)/det;
    if (y<0 || x+y>1) return false;
    // A tenth of a millimetre of clearance avoids testing a facet
    // against its own vertex, including coincident UV seams.
    return v.dot(r)/det>0.0001f;
  }
};

struct Box {
  V lo={1.e5f,1.e5f,1.e5f}, hi={-1.e5f,-1.e5f,-1.e5f};
  void add(V v) {
    lo={min(v.x,lo.x),min(v.y,lo.y),min(v.z,lo.z)};
    hi={max(v.x,hi.x),max(v.y,hi.y),max(v.z,hi.z)};
  }
  bool hit(V p, V inv) const {
    V a=lo-p, b=hi-p;
    float x=a.x*inv.x, y=a.y*inv.y, z=a.z*inv.z;
    float u=b.x*inv.x, v=b.y*inv.y, w=b.z*inv.z;
    float begin=max(max(min(x,u),min(y,v)),max(min(z,w),0.0001f));
    float end=min(min(max(x,u),max(y,v)),max(z,w));
    return end>=begin;
  }
};

struct Branch {
  Box box;
  int start, count, next;
};
vector<Branch> tree;
vector<Facet> tris;

void build(int first, int n) {
  Box box;
  for (int i=first;i<first+n;i++) {
    auto f=tris[i];
    box.add(f.a); box.add(f.a+f.u); box.add(f.a+f.v);
  }
  int root=int(tree.size());
  bool leaf=n<=6;
  tree.push_back({box,first,leaf ? n : 0,0});
  if (!leaf) {
    V size=box.hi-box.lo;
    int axis=size.x>size.y ? 0 : 1;
    if (size.z>size.at(axis)) axis=2;
    auto start=tris.begin()+first;
    nth_element(start,start+n/2,start+n,[axis](const Facet &a, const Facet &b){
      return a.centre().at(axis)<b.centre().at(axis);
    });
    build(first,n/2);
    build(first+n/2,n-n/2);
  }
  tree[root].next=int(tree.size());
}

bool reaches(V p,const Ray &r) {
  for (int i=0;i<int(tree.size());) {
    const auto &branch=tree[i];
    if (!branch.box.hit(p,r.inv)) { i=branch.next; continue; }
    for (int j=0;j<branch.count;j++) {
      if (tris[branch.start+j].hit(p,r.d)) return false;
    }
    ++i;
  }
  return true;
}

int main() {
  uint32_t header[3];
  if (fread(header,sizeof(header),1,stdin)!=1) return 1;
  const auto nverts=header[0], ntris=header[1], samples=header[2];
  vector<V> xyz(nverts);
  if (fread(xyz.data(),sizeof(V),nverts,stdin)!=nverts) return 1;
  for (unsigned i=0;i<ntris;i++) {
    uint32_t abc[3];
    if (fread(abc,sizeof(abc),1,stdin)!=1) return 1;
    V a=xyz[abc[0]];
    tris.push_back({a,xyz[abc[1]]-a,xyz[abc[2]]-a});
  }
  build(0,int(ntris));
  V light[11];
  if (fread(light,sizeof(V),11,stdin)!=11) return 1;
  vector<Ray> rays;
  array<double,12> sums={};
  for (unsigned i=0;i<samples;i++) {
    double y=(2.*i+1)/samples-1., len=sqrt(1.-y*y), a=(i+.5)*2.3999632297286533;
    V d={float(cos(a)*len),float(y),float(sin(a)*len)};
    Ray r={d,{1.f/d.x,1.f/d.y,1.f/d.z},{}};
    for (int k=0;k<12;k++) {
      r.weight[k]=k==11 ? 1.f : expf((d.dot(light[k])-1.f)*(k<9 ? 39.f : 14.f));
      sums[k]+=r.weight[k];
    }
    rays.push_back(r);
  }
  vector<array<uint8_t,12>> result(nverts);
  atomic<unsigned> cursor{0};
  vector<thread> pool;
  auto process=[&](){
    for (;;) {
      unsigned first=cursor.fetch_add(16);
      if (first>=nverts) return;
      for (unsigned i=first;i<min(first+16,nverts);i++) {
        array<float,12> vis={};
        for (const auto &r : rays) if (reaches(xyz[i],r))
          for (int k=0;k<12;k++) vis[k]+=r.weight[k];
        for (int k=0;k<12;k++) {
          double v=vis[k]/sums[k]*(k==11 ? 2. : 1.);
          result[i][k]=uint8_t(lround(min(1.,v)*255));
        }
      }
    }
  };
  for (unsigned i=0;i<clamp(thread::hardware_concurrency(),1u,6u);i++) pool.emplace_back(process);
  for (auto &w: pool) w.join();
  if (fwrite(result.data(),12,nverts,stdout)!=nverts) return 1;
}
