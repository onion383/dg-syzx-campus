import * as THREE from 'three'

export function galleryBuilder(g:THREE.Group, alloy:THREE.Material,
  rod:(mat:THREE.Material,a:THREE.Vector3,b:THREE.Vector3,t:number)=>void){
  const acrylic=new THREE.MeshStandardMaterial({color:0x167492,roughness:.24,metalness:.13,
    transparent:true,opacity:.72,depthWrite:false,side:THREE.DoubleSide})
  return function vault(point:(u:number,v:number,h:number)=>THREE.Vector3, length:number,w:number,bays:number) {
    const segments=12
    const verts:THREE.Vector3[]=[], indices:number[]=[]
    function arch(i:number,j:number) {
      const t=j/segments*2-1
      return point(length*i/bays,w*.5*t,.59*(1-t*t))
    }
    for(let i=0;i<=bays;i++) {
      for(let j=0;j<=segments;j++) {
        const p=arch(i,j)
        const k=verts.length
        verts.push(p)
        if(j<segments) rod(alloy,p,arch(i,j+1),i%2===0?.068:.046)
        if(i===0 && j%3===0) rod(alloy,p,arch(bays,j),j===0||j===segments?.1:.036)
        if(i<bays && j<segments) indices.push(k,k+1,k+segments+1,k+1,k+segments+2,k+segments+1)
      }
      if(i%2===0) {
        for(const s of [-1,1]) rod(alloy,point(length*i/bays,s*w*.49,-.38),point(length*i/bays,s*w*.31,.32),.044)
      }
    }
    const panels=new THREE.BufferGeometry().setFromPoints(verts)
    panels.setIndex(indices)
    panels.computeVertexNormals()
    const mesh=new THREE.Mesh(panels,acrylic)
    mesh.receiveShadow=true
    g.add(mesh)
  }
}
