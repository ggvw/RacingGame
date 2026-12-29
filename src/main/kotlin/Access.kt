package racing

import jakarta.servlet.*
import jakarta.servlet.annotation.WebFilter
import jakarta.servlet.http.*
import java.util.concurrent.ConcurrentHashMap

@WebFilter(urlPatterns=["/*"],asyncSupported=true)
class Access:Filter {
    private val addresses=ConcurrentHashMap<String,Window>()
    private class Window(var since:Long,var requests:Int=0,var upgrades:Int=0)
    override fun doFilter(request:ServletRequest,response:ServletResponse,chain:FilterChain){
        val http=request as HttpServletRequest
        val now=nowMillis()
        if(addresses.size>4096)addresses.entries.removeIf{now-it.value.since>60000}
        val window=addresses.computeIfAbsent(request.remoteAddr){Window(now)}
        val upgrade=http.getHeader("Upgrade")?.equals("websocket",true)==true
        val limited=synchronized(window){
            if(now-window.since>=10000){
                window.since=now;window.requests=0;window.upgrades=0
            }
            ++window.requests>600 || (upgrade && ++window.upgrades>80)
        }
        if(limited){(response as HttpServletResponse).sendError(429);return}
        if(upgrade){
            val expected=System.getProperty("racing.origin")?:http.scheme+"://"+http.getHeader("Host")
            if(http.getHeader("Origin")!=expected){(response as HttpServletResponse).sendError(403);return}
        }
        chain.doFilter(request,response)
    }
}
