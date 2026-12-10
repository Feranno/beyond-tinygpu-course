// Solution: cache, parts 1-3. Passes cache_1, cache_2 and cache_3.
// Sits between one core's fetcher and the program memory controller. 32 lines, one instruction each.
module cache (
  input  logic        clk,
  input  logic        reset,
  // From the fetcher (the cache plays memory)
  input  logic        f_read_valid,
  input  logic [7:0]  f_read_address,
  output logic        f_read_ready,
  output logic [15:0] f_read_data,
  // To the program memory controller (the cache plays the fetcher)
  output logic        m_read_valid,
  output logic [7:0]  m_read_address,
  input  logic        m_read_ready,
  input  logic [15:0] m_read_data,
  output logic [15:0] hits              // part 2: fetches answered from the cache
);
  localparam IDLE = 2'd0, MISSING = 2'd1, ANSWERED = 2'd2;
  logic [1:0]  state;
  logic [15:0] line  [32];              // the instructions
  logic [7:0]  tag   [32];              // which address each line holds
  logic [31:0] valid;                   // which lines hold anything yet

  logic [4:0] index;
  logic       hit;
  assign index = f_read_address[4:0];
  assign hit   = valid[index] && tag[index] == f_read_address;

  always_ff @(posedge clk) begin
    if (reset) begin
      state <= IDLE; valid <= 0; hits <= 0;
      f_read_ready <= 0; f_read_data <= 0; m_read_valid <= 0; m_read_address <= 0;
    end else begin
      case (state)
        IDLE:
          if (f_read_valid) begin
            if (hit) begin
              f_read_ready <= 1;
              f_read_data  <= line[index];
              hits <= hits + 1;
              state <= ANSWERED;
            end else begin
              m_read_valid   <= 1;
              m_read_address <= f_read_address;
              state <= MISSING;
            end
          end
        MISSING:
          if (m_read_ready) begin
            m_read_valid <= 0;
            line[m_read_address[4:0]]  <= m_read_data;
            tag[m_read_address[4:0]]   <= m_read_address;
            valid[m_read_address[4:0]] <= 1;
            f_read_ready <= 1;
            f_read_data  <= m_read_data;
            state <= ANSWERED;
          end
        ANSWERED: begin
          f_read_ready <= 0;
          state <= IDLE;
        end
        default: state <= IDLE;
      endcase
    end
  end
endmodule
