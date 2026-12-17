package com.app.agent;

import static org.junit.jupiter.api.Assertions.assertEquals;

import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;

class AgentControllerValidationTest {
    @Test
    void rejectsEmptyChatRequestWithBadRequest() {
        AgentController controller = new AgentController();
        ResponseEntity<String> resp = controller.chat("   ");
        assertEquals(HttpStatus.BAD_REQUEST, resp.getStatusCode());
    }
}
