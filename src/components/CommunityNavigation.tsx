"use client";
import Link from "next/link";
import { Icon } from "@/components/Icon";

/**
 * Community keeps the site's global header and mobile tab bar.
 * This contextual navigation is desktop-only; the mobile navigation is
 * intentionally shared with the homepage through Nav.tsx.
 */
export default function CommunityNavigation({active="feed"}:{active?:string}) {
 const links=[
  {href:"/community",label:"Feed",icon:"home" as const,key:"feed"},
  {href:"/community/discover",label:"Temukan trader",icon:"search" as const,key:"discover"},
  {href:"/community/requests",label:"Koneksi",icon:"users" as const,key:"requests"},
  {href:"/community/profile",label:"Profil saya",icon:"user" as const,key:"profile"},
  {href:"/community/settings",label:"Pengaturan",icon:"sliders" as const,key:"settings"}
 ];
 return <nav className="community-subnav" aria-label="Navigasi Community">
  <div className="community-subnav-inner">
   <span className="community-subnav-label">COMMUNITY</span>
   <div className="community-subnav-links">
    {links.map(x=><Link key={x.key} href={x.href} className={active===x.key?"active":""}><Icon name={x.icon} size={15}/>{x.label}</Link>)}
   </div>
  </div>
 </nav>;
}
