// One pointer owns the aim; one owns the release. A firing thumb may take
// over an existing one-finger swing without moving the aim or resetting power.
export class PointerControls {
 constructor({begin,release,cancel,aim,holding}){Object.assign(this,{begin,release,cancel,aim,holding});this.aimId=null;this.fireId=null;this.owner=null;}
 aimDown(id,event){if(this.aimId!==null)return false;this.aimId=id;this.aim(event);if(this.fireId===null&&this.begin())this.owner={kind:'aim',id};return true;}
 aimMove(id,event){if(id===this.aimId)this.aim(event);}
 aimUp(id){if(id!==this.aimId)return;this.aimId=null;if(this.owner?.kind==='aim'&&this.owner.id===id){this.owner=null;this.release();}}
 fireDown(id){if(this.fireId!==null)return false;this.fireId=id;this.holding(true);if(this.owner?.kind==='aim'||this.begin())this.owner={kind:'fire',id};return true;}
 fireUp(id){if(id!==this.fireId)return;this.fireId=null;this.holding(false);if(this.owner?.kind==='fire'&&this.owner.id===id){this.owner=null;this.release();}}
 cancelPointer(id){if(id===this.aimId)this.aimId=null;if(id===this.fireId){this.fireId=null;this.holding(false);}if(this.owner?.id===id){this.owner=null;this.cancel();}}
 cancelSwing(){this.owner=null;this.holding(false);this.cancel();}
 reset(){this.aimId=null;this.fireId=null;this.owner=null;this.holding(false);this.cancel();}
}
