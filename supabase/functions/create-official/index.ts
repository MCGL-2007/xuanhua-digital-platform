import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
const cors={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS"};
const allowedModules=new Set(["notices","laws","election","institutions","feedback","files","official_docs","parliament","meetings","governance_tasks"]);
Deno.serve(async(req:Request)=>{
 if(req.method==="OPTIONS")return new Response("ok",{headers:cors});
 if(req.method!=="POST")return Response.json({error:"Method not allowed"},{status:405,headers:cors});
 const url=Deno.env.get("SUPABASE_URL"),anon=Deno.env.get("SUPABASE_ANON_KEY"),service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
 if(!url||!anon||!service)return Response.json({error:"Server configuration incomplete"},{status:500,headers:cors});
 const authHeader=req.headers.get("Authorization")??"";
 const callerClient=createClient(url,anon,{global:{headers:{Authorization:authHeader}}});
 const {data:{user:caller},error:authError}=await callerClient.auth.getUser();
 if(authError||!caller)return Response.json({error:"Unauthorized"},{status:401,headers:cors});
 const admin=createClient(url,service);
 const {data:actor}=await admin.from("profiles").select("role,active").eq("id",caller.id).maybeSingle();
 if(!actor||actor.role!=="superadmin"||!actor.active)return Response.json({error:"Only the designated superadmin can create officials"},{status:403,headers:cors});
 let createdUserId:string|null=null;
 try{
  const body=await req.json();
  const username=String(body.username??"").trim(),email=String(body.email??"").trim().toLowerCase(),password=String(body.password??"");
  const displayName=String(body.display_name??username).trim(),department=String(body.department??"").trim();
  const requestedScopes=Array.isArray(body.scopes)?body.scopes:[];
  if(!/^[a-zA-Z0-9_.-]{3,40}$/.test(username))throw new Error("用户名须为3至40位字母、数字或 . _ -");
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))throw new Error("必须填写真实有效的邮箱地址");
  if(password.length<12)throw new Error("初始密码至少12位");
  if(!displayName)throw new Error("姓名或职务不能为空");
  if(requestedScopes.length<1||requestedScopes.length>10||requestedScopes.some((x:unknown)=>typeof x!=="string"||!allowedModules.has(x)))throw new Error("授权范围无效");
  if(requestedScopes.includes("governance_tasks")){
   if(!department)throw new Error("政务任务工作人员必须选择所属部门");
   const {data:dept,error:deptError}=await admin.from("institutions").select("id").eq("name",department).eq("category","department").eq("active",true).maybeSingle();
   if(deptError||!dept)throw new Error("所属部门必须来自当前有效的国家机构名录");
  }
  const {data:created,error:createError}=await admin.auth.admin.createUser({email,password,email_confirm:true,user_metadata:{username,display_name:displayName}});
  if(createError||!created.user)throw createError??new Error("Could not create account");
  createdUserId=created.user.id;
  const {error:profileError}=await admin.from("profiles").upsert({id:created.user.id,username,display_name:displayName,role:"official",department,active:true},{onConflict:"id"});
  if(profileError)throw profileError;
  const scopeRows=[...new Set(requestedScopes as string[])].map(module=>({user_id:created.user!.id,module,can_read:true,can_create:true,can_update:true,can_delete:false}));
  const {error:scopeError}=await admin.from("role_scopes").insert(scopeRows);
  if(scopeError)throw scopeError;
  const {error:auditError}=await admin.from("audit_logs").insert({actor_id:caller.id,action:"official.create",module:"accounts",record_id:created.user.id,detail:{username,department,scopes:[...new Set(requestedScopes)]}});
  if(auditError)throw auditError;
  return Response.json({id:created.user.id,username,email,role:"official"},{status:201,headers:cors});
 }catch(e){
  if(createdUserId){await admin.from("role_scopes").delete().eq("user_id",createdUserId);await admin.from("profiles").delete().eq("id",createdUserId);await admin.auth.admin.deleteUser(createdUserId);}
  return Response.json({error:e instanceof Error?e.message:"Request failed"},{status:400,headers:cors});
 }
});
