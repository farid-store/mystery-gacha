"use client";
import Link from "next/link";
import { Icon } from "@/components/Icon";
export default function CommunityNavigation({active="feed"}:{active?:string}) {
 const links=[{href:"/community",label:"Feed",icon:"home" as const,key:"feed"},{href:"/community/discover",label:"Temukan trader",icon:"search" as const,key:"discover"},{href:"/community/requests",label:"Koneksi",icon:"users" as const,key:"requests"},{href:"/community/settings",label:"Profil",icon:"user" as const,key:"settings"}];
 return <>
  <header className="community-subnav"><Link href="/community" className="community-subnav-brand"><span>GB</span><b>Community</b></Link><nav aria-label="Navigasi komunitas">{links.map(x=><Link key={x.key} href={x.href} className={active===x.key?"active":""}><Icon name={x.icon} size={16}/>{x.label}</Link>)}</nav><Link className="community-subnav-bell" href="/notifications" aria-label="Notifikasi"><Icon name="bell" size={18}/></Link></header>
  <nav className="community-mobile-nav">{links.map(x=><Link key={x.key} className={active===x.key?"active":""} href={x.href}><Icon name={x.icon} size={19}/><span>{x.label==="Temukan trader"?"Cari":x.label}</span></Link>)}</nav>
 </>;
}