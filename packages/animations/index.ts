export * from "gsap";
export * from "gsap/ScrollTrigger";
export * from "gsap/MotionPathPlugin";

import { gsap } from "gsap";
import { MotionPathPlugin } from "gsap/MotionPathPlugin";
import { ScrollTrigger } from "gsap/ScrollTrigger";

gsap.registerPlugin(MotionPathPlugin, ScrollTrigger);
