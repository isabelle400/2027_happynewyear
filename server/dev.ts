import server from '../api/ws.ts'
server.listen(Number(process.env.PORT || 4083),'127.0.0.1',()=>console.log('village socket ready'))
